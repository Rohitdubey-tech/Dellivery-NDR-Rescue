import { hasHouseWord } from "./address.js";
import { norm } from "./text.js";
/** Masks phones, emails, pincodes, long numbers and UPI ids. Used for every log line. */
export const maskText = (s) =>
  norm(s)
    .replace(/[\w.+-]+@[\w.-]+/g, "[EMAIL_OR_UPI]")
    .replace(/(?:\+?91[\s-]?)?(?<!\d)[6-9](?:[\s-]?\d){9}(?!\d)/g, "[PHONE]")
    .replace(/(?<!\d)\d{3} ?\d{3}(?!\d)/g, "[PINCODE]")
    .replace(/\d{5,}/g, "[NUMBER]");

/** Stronger masking for model prompts: also removes this customer's name and anything address-shaped. */
export function maskForModel(s, known, found = []) {
  let t = maskText(s);
  const kill = (v, tag) => {
    if (v && v.length > 2)
      t = t.replace(new RegExp(norm(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu"), tag);
  };
  for (const f of found) kill(f, "[ADDRESS]");
  kill(known.line1, "[ADDRESS]");
  kill(known.landmark, "[ADDRESS]");
  kill(known.name, "[NAME]");
  for (const p of known.name?.split(" ") ?? []) kill(p, "[NAME]");
  return t
    .split(/([,;\n]|[.।](?=\s|$))/u)
    .map((seg) => (hasHouseWord(seg) && /\d/.test(seg) ? " [ADDRESS]" : seg))
    .join("");
}
export const maskPhone = (p) => (p ? `${"•".repeat(Math.max(0, p.length - 4))}${p.slice(-4)}` : "");
const SENSITIVE = /phone|line1|landmark|name|address|key|token|authorization/i;
/** Structured logger. Field names that can hold PII are dropped and free text is masked. */
export function log(event, data = {}) {
  if (process.env.NODE_ENV === "test") return;
  const safe = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [
      k,
      SENSITIVE.test(k)
        ? "[MASKED]"
        : typeof v === "string"
          ? k === "awb" || k === "conv" || (k === "error" && !/\d{5}/.test(v))
            ? v
            : maskText(v)
          : v,
    ]),
  );
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ...safe }));
}
