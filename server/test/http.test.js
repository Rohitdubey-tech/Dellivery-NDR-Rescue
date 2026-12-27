import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { config, world } from "./helpers.js";
const { createApp } = await import("../src/app.js");
const w = await world({ loseWrites: 0.3, fail500: 0.1 });
let base = "";
let server;
before(async () => {
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
  config.tmsApiKey = "test-key";
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await w.mock.close();
});
const post = async (path, b, h = {}) => {
  const r = await fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...h },
    body: JSON.stringify(b),
  });
  return { status: r.status, json: await r.json() };
};
test("eval hooks follow the published contract", async () => {
  const n = w.mock.addNdr();
  const a = await post("/api/eval/conversations", { awb: n.awb, tms_api_key: "test-key" });
  assert.equal(a.status, 200);
  assert.deepEqual(Object.keys(a.json).sort(), ["conversation_id", "messages"]);
  assert.deepEqual(Object.keys(a.json.messages[0]), ["text"]);
  const m = (text) => post(`/api/eval/conversations/${a.json.conversation_id}/messages`, { text });
  await m("kal shaam ko aana");
  const r = await m("haan");
  assert.deepEqual(Object.keys(r.json), ["messages"]);
  assert.equal(w.mock.shipments.get(n.awb).writes.length, 1);
});
test("eval hooks: bad key, unknown AWB, missing fields, flag off", async () => {
  assert.equal((await post("/api/eval/conversations", { awb: "X", tms_api_key: "nope" })).status, 401);
  assert.equal((await post("/api/eval/conversations", { awb: "X", tms_api_key: "test-key" })).status, 404);
  assert.equal((await post("/api/eval/conversations", {})).status, 400);
  config.evalHooks = false;
  assert.equal((await post("/api/eval/conversations", { awb: "X", tms_api_key: "test-key" })).status, 404);
  config.evalHooks = true;
});
test("takeover silences the agent, blocks promises, and the desk can book once", async () => {
  const n = w.mock.addNdr(),
    h = { "x-ops": "1" };
  const { json } = await post("/api/ops/start", { awb: n.awb }, h);
  const c = `/api/ops/conversations/${json.id}`;
  assert.equal((await post(`${c}/takeover`, {})).status, 403);
  assert.equal((await post(`${c}/reply`, { text: "Hi" }, h)).status, 409);
  assert.equal((await post(`${c}/takeover`, {}, h)).status, 200);
  assert.equal((await post(`${c}/reply`, { text: "We can give you 10% off" }, h)).status, 422);
  assert.equal((await post(`${c}/reply`, { text: "Hello, I am from the desk" }, h)).status, 200);
  const d = await (await fetch(base + c)).json();
  assert.ok(!JSON.stringify(d.shipment).includes(n.customer.phone));
  const chat = await post(`/api/chat/${d.conv.token}/messages`, { text: "tomorrow evening" });
  assert.deepEqual(chat.json.messages, []);
  assert.equal((await post(`${c}/book`, { date: "2026-12-23", slot: "evening" }, h)).status, 200);
  assert.equal((await post(`${c}/book`, { date: "2026-12-24", slot: "evening" }, h)).status, 409);
  assert.equal(w.mock.shipments.get(n.awb).writes.length, 1);
  const s = await (await fetch(`${base}/api/ops/summary`)).json();
  assert.equal(s.metrics.rescued, 1);
  assert.equal(s.metrics.contacted, 1);
});
test("the console needs the password when one is set, chat links do not", async () => {
  config.opsPassword = "pw";
  assert.equal((await fetch(`${base}/api/ops/summary`)).status, 401);
  assert.equal(
    (await fetch(`${base}/api/ops/summary`, { headers: { authorization: `Basic ${btoa("ops:pw")}` } }))
      .status,
    200,
  );
  assert.equal((await fetch(`${base}/api/chat/unknown`)).status, 404);
  config.opsPassword = "";
});
test("insights add up, and brand settings are checked and saved", async () => {
  const i = await (await fetch(`${base}/api/ops/insights`)).json();
  assert.equal(
    i.by_language.reduce((a, x) => a + x.contacted, 0),
    i.metrics.contacted,
  );
  assert.equal(
    i.by_reason.reduce((a, x) => a + x.rescued, 0),
    i.metrics.rescued,
  );
  const h = { "x-ops": "1" };
  assert.equal(
    (
      await post(
        "/api/ops/brands",
        { brand: "Plum", tone: "formal", allowed_actions: ["rto"], languages: [] },
        h,
      )
    ).status,
    422,
  );
  assert.equal((await post("/api/ops/brands", { brand: "Nope" }, h)).status, 404);
  assert.equal(
    (
      await post(
        "/api/ops/brands",
        { brand: "Plum", tone: "formal", allowed_actions: ["reattempt", "hack"], languages: ["en"] },
        h,
      )
    ).status,
    200,
  );
  const b = await (await fetch(`${base}/api/ops/brands`)).json();
  assert.deepEqual(
    b.brands.find((x) => x.brand === "Plum"),
    { brand: "Plum", tone: "formal", allowed_actions: ["reattempt"], languages: ["en"] },
  );
});
test("the welcome page is public, every console page is locked", async () => {
  config.opsPassword = "pw";
  try {
    // 503 means the React app is not built, which is fine here: the page was still not locked.
    assert.ok([200, 503].includes((await fetch(`${base}/`)).status));
    for (const path of ["/inbox", "/insights", "/brands"])
      assert.equal((await fetch(base + path)).status, 401, path);
  } finally {
    config.opsPassword = "";
  }
});
