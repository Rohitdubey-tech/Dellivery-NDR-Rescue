import { norm, words } from "./text.js";

const PIN_KEY = "pin\\s*code|pincode|pin|zip|पिनकोड|पिन कोड|पिन|பின்கோடு|பின் கோடு|பின்";
const HOUSE = words(
  "flat|house|plot|road|rd|nagar|street|st|sector|lane|colony|apartment|apartments|apt|block|floor|gali|galli|society|tower|wing|phase|cross|main|layout|extension|villa|makaan|makan|h\\.?no|door|मकान|फ्लैट|गली|रोड|नगर|सेक्टर|कॉलोनी|मोहल्ला|तल्ला|தெரு|வீடு|நகர்|சாலை|பிளாட்|கதவு",
);
const LM_BEFORE =
  "near by|nearby|near to|near|opposite to|opposite|opp\\.?|behind|beside|next to|landmark(?:\\s+is)?|லேண்ட்மார்க்|लैंडमार्क";
const LM_AFTER =
  "ke paas|ke pass|ke pas|ke samne|ke saamne|ke peeche|ke piche|ke bagal(?: (?:me|mein))?|के पास|के सामने|के पीछे|के बगल(?: में)?|அருகில்|அருகே|பக்கத்தில்|எதிரில்|பின்னால்";
const WRONG = words(
  "wrong|changed|shifted|moved|badal|बदल|மாறி|incorrect|missing|galat|sahi nahi|गलत|छूट|தவறு|தவறான|இல்லை|sorry|maaf|माफ|மன்னிக்கவும்|incomplete|adhura|अधूरा",
);
const CONTACT =
  /\b(?:my|mera|alternate) (?:number|phone|mobile|contact)\b|\bcall (?:me|before|on)\b|\bcall kar|मेरा (?:नंबर|फोन)|என் (?:எண்|போன்)/iu;
const TRAIL = /[\s,;:.\-।]*(?:(?<![\p{L}\p{M}])(?:hai|है|hain|please|pls|ji|and|aur|और))?[\s,;:.\-।]*$/iu;
const LEAD =
  /^[\s,;:.\-।]*(?:(?:hi|hello|yes|haan|ok|no|sorry|please|so|and|aur|it is|it's|its|this is|my|mera|meri|the|new|naya|correct|right|sahi|full|complete|pura|poora|actual|delivery|address|adress|pata|ghar|is|hai|है|हाँ|मेरा|नया|सही|पूरा|पता|என்|புதிய|சரியான|முழு|முகவரி|update|change|to|karo|kar do|deliver|send|at)(?![\p{L}\p{M}\p{N}])[\s,;:.\-।]*)+/iu;

export function parsePincode(text, expected = false) {
  const t = norm(text);
  const keyed = [
    ...t.matchAll(
      new RegExp(`(?:${PIN_KEY})(?:\\s*(?:is|no\\.?|number|hai|है|:|-|=))*\\s*(\\d(?:[\\d ]*\\d)?)`, "giu"),
    ),
  ].at(-1);
  const cands = keyed
    ? [[keyed[1], keyed[0]]]
    : [...t.matchAll(/(?<![\d+])(\d{3} \d{3}|\d{6})(?![\d])/gu)].map((m) => [m[1], m[0]]);
  if (cands.length) {
    const [v, raw] = cands.at(-1);
    const d = v.replace(/ /g, "");
    return /^[1-9]\d{5}$/.test(d) ? { pincode: d, raw } : { bad: d, raw };
  }
  // A wrong-length pincode comes last ("..., 40002"). A bare short number only counts when it is the whole answer.
  const near =
    t.match(/(?:^|[, ])(\d{5}|\d{7})\s*[.।]?\s*$/u) ??
    (expected ? t.match(/^\D{0,20}?(\d{3,5}|\d{7,8})\D{0,8}$/u) : null);
  return near ? { bad: near[1], raw: near[1] } : {};
}

export function looksLikeAddress(text) {
  const t = norm(text);
  if (parsePincode(t).raw && (!/^\D*\d{6}\D*$/u.test(t) || new RegExp(PIN_KEY, "iu").test(t))) return true;
  return HOUSE.test(t) && /\d/.test(t);
}

/** Reads an address locally. Address text is never sent to the language model. */
export function parseAddress(raw, opts = {}) {
  let t = norm(raw).replace(/\+?\d[\d -]{8,}\d/g, (m) => (m.replace(/\D/g, "").length >= 10 ? " " : m));
  t = t
    .replace(
      /\blandmark (?:is |was )?(?:wrong|incorrect|galat)(?: hai)?\b[\s,.:]*(?:it(?:'s| is)|should be)?/iu,
      "landmark ",
    )
    .replace(/\b((?:house|flat|plot|door) (?:number|no\.?)) is\b/iu, "$1");
  const out = {};
  const pin = parsePincode(t, opts.expecting);
  if (pin.pincode) out.pincode = pin.pincode;
  if (pin.bad) out.badPincode = pin.bad;
  if (pin.raw) t = t.replace(pin.raw, ",");
  t = t.replace(new RegExp(`(?<![\\p{L}\\p{M}])(?:${PIN_KEY})(?![\\p{L}\\p{M}])`, "giu"), ",");
  const after = t.match(new RegExp(`(?:^|[,;.।\\n])\\s*([^,;.।\\n]+?)\\s+(?:${LM_AFTER})`, "iu"));
  const before = t.match(
    new RegExp(
      `(?<![\\p{L}\\p{M}])(?:${LM_BEFORE})(?![\\p{L}\\p{M}])\\s*[:\\-]?\\s*([^,;।\\n]+?)(?=\\s*(?:[,;।\\n]|\\.(?:\\s|$)|$))`,
      "iu",
    ),
  );
  const lm = after ?? before;
  if (lm) {
    const v = clean(lm[1]);
    if (v && !opts.isNoise?.(v)) out.landmark = v;
    t = t.replace(after ? lm[0].replace(/^[,;.।\n]/, "") : lm[0], ",");
  }
  const keep = [];
  for (const s of t.split(/(?<!\b(?:no|st|rd|apt|opp|h|dr|fl))[.।!?\n](?=\s|$|,)/iu)) {
    if ((WRONG.test(s) && !/\d/.test(s)) || CONTACT.test(s)) continue;
    for (const seg of s.split(","))
      if (seg.trim() && !(opts.isNoise?.(seg) && !HOUSE.test(seg))) keep.push(seg.trim());
  }
  const line = clean(keep.join(", ").replace(LEAD, ""));
  if (
    line &&
    !WRONG.test(line) &&
    ((/\d/.test(line) && line.length >= 4) || (opts.expecting && line.length >= 3))
  )
    out.line1 = line;
  return out;
}
const clean = (s) =>
  s
    .replace(TRAIL, "")
    .replace(LEAD, "")
    .replace(/(?:,\s*)+/g, ", ")
    .replace(/^[\s,:.-]+|[\s,:.-]+$/g, "")
    .trim();
export const hasHouseWord = (s) => HOUSE.test(norm(s));
