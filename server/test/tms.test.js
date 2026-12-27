import { test } from "node:test";
import assert from "node:assert/strict";
import {
  config,
  Conversation,
  Write,
  RateLimiter,
  startMock,
  TmsClient,
  TmsError,
  world,
  writeback,
  agent,
} from "./helpers.js";
test("limiter keeps slots free for live customers and serves them first", async () => {
  const l = new RateLimiter(5, 2, 400);
  const order = [];
  const t0 = Date.now();
  const jobs = [];
  for (let i = 0; i < 5; i++)
    jobs.push(l.take("background").then(() => order.push(`b${Date.now() - t0 < 200 ? "early" : "late"}`)));
  jobs.push(l.take("customer").then(() => order.push("c")));
  await Promise.all(jobs);
  assert.equal(order.filter((o) => o === "bearly").length, 3);
  assert.ok(order.indexOf("c") <= 3, order.join());
});
test("pagination returns every NDR once, through random 500s", async () => {
  const m = await startMock({ rpm: 1e9, fail500: 0.2 });
  for (let i = 0; i < 230; i++) m.addNdr();
  const c = new TmsClient("test-key", m.url);
  const seen = new Set();
  let pages = 0;
  for await (const p of c.openNdrs()) {
    pages++;
    for (const n of p) seen.add(n.awb);
  }
  assert.equal(seen.size, 230);
  assert.equal(pages, 5);
  await m.close();
});
test("429 waits for Retry-After and then succeeds", async () => {
  let n = 0;
  const { createServer } = await import("node:http");
  const s = createServer((_, r) => {
    if (n++ === 0) {
      r.writeHead(429, { "retry-after": "1" });
      r.end("{}");
    } else {
      r.writeHead(200);
      r.end('{"ok":true}');
    }
  });
  await new Promise((r) => s.listen(0, r));
  const t = Date.now();
  await new TmsClient("k", `http://127.0.0.1:${s.address().port}`).request("GET", "/x");
  assert.ok(Date.now() - t >= 950);
  assert.equal(n, 2);
  s.close();
});
test("a 4xx is final and is not retried", async () => {
  const m = await startMock({ rpm: 1e9 });
  const before = m.stats.calls;
  await assert.rejects(
    new TmsClient("bad", m.url).request("GET", "/v1/ndr"),
    (e) => e instanceof TmsError && e.definite && e.status === 401,
  );
  assert.equal(m.stats.calls, before + 1);
  await m.close();
});
test("shipment writes without an idempotency key are refused", async () => {
  await assert.rejects(
    new TmsClient("k", "http://127.0.0.1:1").request("POST", "/v1/shipments/A/rto", { body: {} }),
    /idempotency/,
  );
});
test("lost responses never double-book", async () => {
  const w = await world({ loseWrites: 0.6, fail500: 0.2 });
  await Promise.all(
    Array.from({ length: 40 }, async () => {
      const s = await w.open();
      await s.say("tomorrow evening");
      assert.match(await s.say("yes"), /booked/);
      assert.equal(s.writes().filter((x) => x.act === "reattempt").length, 1);
    }),
  );
  assert.ok(w.mock.stats.lost > 10);
  await w.mock.close();
});
test("two YES messages at once book once", async () => {
  const w = await world();
  const s = await w.open();
  await s.say("tomorrow evening");
  await Promise.all([s.say("yes"), s.say("yes"), s.say("haan")]);
  assert.equal(s.writes().length, 1);
  await w.mock.close();
});
test("a second conversation or a changed slot cannot book again", async () => {
  const w = await world();
  const s = await w.open();
  await s.say("tomorrow evening");
  await s.say("yes");
  assert.match(await s.say("make it Thursday morning"), /already booked/);
  assert.equal((await s.conv()).status, "needs_ops");
  const c2 = await agent.startConversation(w.tms, s.n.awb, "eval");
  await agent.receive(c2.conv.id, "Thursday morning");
  await agent.receive(c2.conv.id, "yes");
  assert.equal(s.writes().length, 1);
  await w.mock.close();
});
test("after losing our database, a booking already in the TMS is respected", async () => {
  const w = await world();
  const s = await w.open();
  await s.say("tomorrow evening");
  await s.say("yes");
  await Promise.all([Conversation.deleteMany(), Write.deleteMany()]);
  const c = await agent.startConversation(w.tms, s.n.awb, "eval");
  await agent.receive(c.conv.id, "Thursday morning");
  const r = await agent.receive(c.conv.id, "yes");
  assert.match(r[0].text, /already booked/);
  assert.equal(s.writes().length, 1);
  await w.mock.close();
});
test("when the TMS is down the customer is told it is not confirmed, and the write lands later once", async () => {
  const w = await world();
  const s = await w.open();
  await s.say("tomorrow evening");
  const d = config.tmsDeadlineMs;
  config.tmsDeadlineMs = 60;
  config.evalDeadlineMs = 60;
  w.mock.opts.fail500 = 1;
  const r = await s.say("yes");
  assert.match(r, /not confirmed yet/);
  assert.equal(s.writes().length, 0);
  w.mock.opts.fail500 = 0;
  config.tmsDeadlineMs = d;
  await Write.updateMany({}, { next_at: 0 });
  const [due] = await writeback.dueWrites();
  assert.equal((await writeback.retryWrite(due)).status, "ok");
  await agent.writeSettled(s.id, due.action, due.payload, true);
  assert.equal(s.writes().length, 1);
  assert.equal((await s.conv()).status, "resolved");
  await w.mock.close();
});
test("a booking uses three TMS calls, to spare the shared rate limit", async () => {
  const w = await world();
  const before = w.mock.stats.calls;
  const s = await w.open();
  await s.say("tomorrow evening");
  await s.say("yes");
  assert.equal(w.mock.stats.calls - before, 3);
  assert.equal(s.writes().length, 1);
  await w.mock.close();
});

test("the database itself refuses a second live re-attempt", async () => {
  const row = (id) => ({
    _id: id,
    tenant: "t",
    ndr_id: "N1",
    action: "reattempt",
    status: "pending",
    active: true,
  });
  await Write.create(row("a"));
  await assert.rejects(Write.create(row("b")), (e) => e.code === 11000);
  await Write.updateOne({ _id: "a" }, { status: "rejected", active: false });
  await Write.create(row("b")); // allowed once the first one was refused by the TMS
});

test("a full rate limit makes the pincode check wait, not hand the chat to the desk", async () => {
  const saved = [config.tmsDeadlineMs, config.evalDeadlineMs];
  const { open, tms } = await world();
  const s = await open({ reason_code: "ADDRESS_ISSUE" });
  config.tmsDeadlineMs = 100;
  config.evalDeadlineMs = 3000;
  try {
    tms.limiter.pause(400);
    await s.say("Flat 302, Shanti Apartments, near SBI ATM, 400021");
    assert.notEqual((await s.conv()).status, "needs_ops");
    await s.say("yes");
    const done = s.writes();
    assert.equal(done.length, 1);
    assert.match(JSON.stringify(done), /400021/);
  } finally {
    [config.tmsDeadlineMs, config.evalDeadlineMs] = saved;
  }
});
