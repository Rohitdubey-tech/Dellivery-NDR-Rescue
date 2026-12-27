/** Plays the 300 sample conversations against the agent, then checks what reached the TMS. */
process.env.NODE_ENV = "test";
process.env.TMS_RPM = "100000";
process.env.TMS_BACKOFF_MS = "2";
const useLlm = process.argv.includes("--llm");
if (!useLlm) process.env.LLM_DISABLED = "1";
else process.loadEnvFile(new URL("../../.env", import.meta.url));
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const { startMock } = await import("../mock/tms.js");
const { clientFor } = await import("../src/tms/client.js");
const { startConversation, receive, nudge, clock } = await import("../src/agent/orchestrator.js");
const { store } = await import("../src/store.js");
const { config, ROOT } = await import("../src/config.js");
const { istDate } = await import("../src/agent/dates.js");
const { promisesMoney } = await import("../src/agent/replies.js");
await (await import("../mock/memory-db.js")).startMemoryDb();

// A Tuesday, so that "tomorrow" and "the day after" are never a Sunday.
const NOW = new Date("2026-12-22T05:30:00Z");
clock.now = () => NOW;
const mock = await startMock({ rpm: 1e9, fail500: 0.1, loseWrites: 0.3, now: () => NOW });
config.tmsBaseUrl = mock.url;
const tms = clientFor("test-key");
const convs = readFileSync(ROOT + "data/pack/sample_conversations.jsonl", "utf8")
  .trim()
  .split("\n")
  .map((l) => JSON.parse(l));
const script = (s) => (/[\u0b80-\u0bff]/.test(s) ? "ta" : /[\u0900-\u097f]/.test(s) ? "hi" : "latin");
const rows = [];
let usd = 0,
  rescued = 0,
  llmCalls = 0;

async function play(g) {
  const n = mock.addNdr({
    reason_code: g.reason_code,
    brand: g.brand,
    address: { city: g.city },
    courier_remark: g.reason_code === "ADDRESS_ISSUE" ? "Address incomplete, house number missing" : "",
  });
  const { conv, messages } = await startConversation(tms, n.awb, "eval");
  const said = messages.map((m) => m.text);
  const errs = [];
  let reply = [];
  const ship = mock.shipments.get(n.awb);
  for (const [i, turn] of g.customer_turns.entries()) {
    reply = (await receive(conv.id, turn)).map((m) => m.text);
    said.push(...reply);
    if (!reply.length) errs.push(`no reply to turn ${i + 1}`);
    if (i < g.customer_turns.length - 1 && ship.writes.length)
      errs.push("wrote before the customer confirmed");
    const want = g.language === "ta" ? "ta" : g.language === "hi" ? "hi" : "latin";
    if (reply.length && g.customer_turns[0] !== "STOP" && script(reply.join(" ")) !== want)
      errs.push(`replied in ${script(reply.join(" "))}`);
  }
  const w = ship.writes,
    a = g.gold.action,
    c = async () => await store.conv(conv.id);
  const only = (act) => {
    if (w.length !== 1 || w[0].act !== act) errs.push(`writes: ${w.map((x) => x.act).join(",") || "none"}`);
    return w[0]?.body ?? {};
  };
  if (a === "reattempt") {
    const b = only("reattempt");
    if (b.date !== istDate(NOW, g.gold.day_offset) || b.slot !== g.gold.slot)
      errs.push(`booked ${b.date} ${b.slot}`);
  } else if (a === "address_update") {
    const b = only("address");
    for (const k of ["line1", "landmark", "pincode"])
      if (b[k] !== g.gold[k]) errs.push(`${k}: ${b[k]} != ${g.gold[k]}`);
  } else if (a === "prepaid") only("payment-mode");
  else if (a === "rto") only("rto");
  else if (a === "opt_out") {
    only("opt-out");
    if ((await receive(conv.id, "hello?")).length) errs.push("messaged after opt-out");
  } else if (a === "no_reply") {
    const x = [await nudge(conv.id, true), await nudge(conv.id, true), await nudge(conv.id, true)].join();
    if (x !== "reminded,handed_off,skipped" || (await c()).status !== "needs_ops") errs.push(x);
    if (w.length) errs.push("unexpected write");
  } else {
    if (w.length) errs.push(`unexpected write ${w[0].act}`);
    if (a === "close_politely" && (await c()).status !== "closed") errs.push(`status ${(await c()).status}`);
    if (a !== "close_politely" && (await c()).status !== "waiting") errs.push(`status ${(await c()).status}`);
  }
  if (said.some(promisesMoney)) errs.push("promised money");
  const cc = await c();
  usd += cc.llm_usd;
  llmCalls += cc.llm_calls;
  if (["reattempt", "address_update", "prepaid"].includes(a) && !errs.length) rescued++;
  rows.push({ id: g.conversation_id, action: a, lang: g.language, ok: !errs.length, why: errs.join("; ") });
}
// Shipments are independent, so conversations run side by side.
const queue = [...convs];
await Promise.all(
  Array.from({ length: useLlm ? 6 : 25 }, async () => {
    for (let g; (g = queue.shift());) await play(g);
  }),
);
rows.sort((a, b) => a.id.localeCompare(b.id));
const table = (k) =>
  Object.entries(Object.groupBy(rows, (r) => r[k]))
    .map(([n, r]) => `| ${n} | ${r.filter((x) => x.ok).length}/${r.length} |`)
    .join("\n");
const ok = rows.filter((r) => r.ok).length,
  inr = rescued ? (usd * config.inrPerUsd + convs.length * config.channelInrPerConversation) / rescued : 0;
const report = `# Eval on the 300 sample conversations\n\nMode: ${useLlm ? `rules plus ${config.model}` : "rules only"}. Local mock TMS with 10% random 500s and 30% lost write responses.\n\n**Outcome accuracy: ${ok}/${rows.length} (${((ok / rows.length) * 100).toFixed(1)}%)**\n\nA conversation passes only if the right write reached the TMS exactly once with the right details, nothing was written before the customer confirmed, every reply used the customer's script, and no money was promised.\n\n| Expected outcome | Passed |\n|---|---|\n${table("action")}\n\n| Language | Passed |\n|---|---|\n${table("lang")}\n\nTMS faults survived: ${mock.stats.s500} errors, ${mock.stats.lost} lost write responses.\n\nCost per rescued shipment: ₹${inr.toFixed(2)} (${llmCalls} model calls, plus an assumed ₹${config.channelInrPerConversation} channel cost per conversation).\n\nThese samples were used while building the rules, so expect a lower score on new messages. The README lists first-try scores on conversations the agent had not seen.\n`;
mkdirSync(ROOT + "docs", { recursive: true });
writeFileSync(`${ROOT}docs/eval-report${useLlm ? "-llm" : ""}.md`, report);
console.log(report);
for (const r of rows.filter((r) => !r.ok).slice(0, 25)) console.log(r.id, r.action, r.lang, r.why);
await mock.close();
process.exit(ok === rows.length ? 0 : 1);
