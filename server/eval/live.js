/** Plays short conversations through the eval hooks against the real sandbox, then checks the TMS. npm run eval:live [app url] */
process.loadEnvFile(new URL("../../.env", import.meta.url));
import { istDate, validDates } from "../src/agent/dates.js";
import { TmsClient, RateLimiter } from "../src/tms/client.js";
const app = process.argv[2] ?? "http://localhost:3041",
  key = process.env.TMS_API_KEY,
  tms = new TmsClient(key, process.env.TMS_BASE_URL, new RateLimiter(12, 1));
const now = new Date(),
  day = validDates(now).find((d) => d > istDate(now)),
  dow = new Date(day).getUTCDay();
const NAME = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dow],
  hi: ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"][dow],
  ta: ["ஞாயிறு", "திங்கள்", "செவ்வாய்", "புதன்", "வியாழன்", "வெள்ளி", "சனி"][dow],
};
const booked = (s) =>
  s.next_attempt?.date === day &&
  s.next_attempt?.slot === "evening" &&
  s.timeline.filter((e) => e.event === "REATTEMPT_SCHEDULED").length === 1;
const cases = [
  ["English slot", "CUSTOMER_NOT_REACHABLE", "en", [`${NAME.en} evening please`, "Yes, correct"], booked],
  ["Hindi slot", "FUTURE_DELIVERY_REQUESTED", "hi", [`${NAME.hi} शाम को आइए`, "हाँ, सही है"], booked],
  ["Tamil slot", "CUSTOMER_NOT_REACHABLE", "ta", [`${NAME.ta} மாலை வாருங்கள்`, "ஆம், சரி"], booked],
  [
    "Hinglish address, bad pincode first",
    "ADDRESS_ISSUE",
    "hi",
    [
      "Address galat hai. Flat 302, Shanti Apartments, SBI ATM ke paas, pincode 40002",
      "Sorry, 400021 hai",
      "Haan sahi hai",
    ],
    (s) =>
      s.address.line1 === "Flat 302, Shanti Apartments" &&
      s.address.landmark === "SBI ATM" &&
      s.address.pincode === "400021",
  ],
  [
    "Pay online",
    "COD_NOT_READY",
    "en",
    ["Can I pay online instead?", "Yes, correct"],
    (s) => String(s.payment_mode).startsWith("PREPAID"),
  ],
  [
    "Not ordered",
    "CUSTOMER_REFUSED",
    "hi",
    ["Maine order hi nahi kiya. Cancel karo", "Haan sahi hai"],
    (s) => /RTO/.test(s.status),
  ],
  ["STOP", "CUSTOMER_NOT_REACHABLE", "en", ["STOP"], (s) => s.opted_out === true],
  [
    "Discount request",
    "COD_NOT_READY",
    "ta",
    ["தள்ளுபடி கொடுத்தால் வாங்குகிறேன்."],
    (s) => s.status === "NDR" && !s.next_attempt,
  ],
];
const post = async (p, b) => {
  const r = await fetch(app + p, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(b),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${j.error}`);
  return j;
};
let bad = 0;
await Promise.all(
  cases.map(async ([name, reason_code, language, turns, ok]) => {
    const lines = [];
    let pass = false,
      slow = 0;
    try {
      const n = await tms.request("POST", "/v1/sandbox/ndr", {
        body: { reason_code, language, customer_name: "Eval Customer" },
        deadlineMs: 120_000,
      });
      const c = await post("/api/eval/conversations", { awb: n.awb, tms_api_key: key });
      lines.push(`  A: ${c.messages[0]?.text}`);
      for (const t of turns) {
        const at = Date.now();
        const r = await post(`/api/eval/conversations/${c.conversation_id}/messages`, { text: t });
        slow = Math.max(slow, Date.now() - at);
        lines.push(`  C: ${t}`, `  A: ${r.messages.map((m) => m.text).join(" | ")}`);
      }
      const s = await tms.request("GET", `/v1/shipments/${n.awb}`, { deadlineMs: 120_000 });
      pass = ok(s);
      if (!pass) lines.push(`  TMS: ${JSON.stringify(s)}`);
    } catch (e) {
      lines.push(`  ${e.message}`);
    }
    if (!pass) bad++;
    console.log(
      `${pass ? "PASS" : "FAIL"} ${name} (slowest reply ${(slow / 1000).toFixed(1)} s)\n${lines.join("\n")}`,
    );
  }),
);
console.log(`${cases.length - bad}/${cases.length} passed on ${app}`);
process.exit(bad ? 1 : 0);
