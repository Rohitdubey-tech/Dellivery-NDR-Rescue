import { hasHouseWord } from "./address.js";
import { norm, words } from "./text.js";

const DAY = 86400000;
/** Calendar date in IST as YYYY-MM-DD. */
export const istDate = (now, offset = 0) =>
  new Date(now.getTime() + 5.5 * 3600000 + offset * DAY).toISOString().slice(0, 10);
export const istHour = (now) => new Date(now.getTime() + 5.5 * 3600000).getUTCHours();
export const weekday = (iso) => new Date(iso + "T00:00:00Z").getUTCDay();
export const dayDiff = (iso, now) => Math.round((Date.parse(iso) - Date.parse(istDate(now))) / DAY);
const SLOT_END = { morning: 12, afternoon: 16, evening: 20 };

export function checkDate(date, slot, now) {
  const d = dayDiff(date, now);
  if (d < 0) return "past";
  if (d > 3) return "too_far";
  if (weekday(date) === 0) return "sunday";
  if (d === 0 && (slot ? istHour(now) >= SLOT_END[slot] : istHour(now) >= SLOT_END.evening))
    return "slot_passed";
}
export function validDates(now) {
  return [0, 1, 2, 3].map((o) => istDate(now, o)).filter((d) => !checkDate(d, undefined, now));
}

const REL = [
  [
    words(
      "day after tomorrow|day after tmrw|day after|overmorrow|parso|parson|parsoon|परसों|परसो|நாளை மறுநாள்|நாளைமறுநாள்|நாளை மறுதினம்|நாளன்னைக்கு|நாளை மறு நாள்|naalai marunaal|nalai marunal|nalannaikku|naalanaiku",
      "giu",
    ),
    2,
  ],
  [
    words(
      "tomorrow|next day|following day|agle din|agla din|अगले दिन|அடுத்த நாள்|tommorow|tomorow|tmrw|tmr|tmrow|kal|कल|நாளை|நாளைக்கு|நாளைக்கி|naalai|nalai|naalaikku|nalaikku|nalaiku",
      "giu",
    ),
    1,
  ],
  [words("today|tonight|aaj|आज|இன்று|இன்னைக்கு|இன்றைக்கு|indru|innaikku|innaiku", "giu"), 0],
  [words("narso|narson|tarso|नरसों|तरसों", "giu"), 3],
];
const WEEK = [
  words("sunday|sun|ravivar|raviwar|itvaar|itwar|itvar|sunday ko|रविवार|इतवार|संडे|ஞாயிறு|ஞாயிற்று", "giu"),
  words("monday|mon|somvar|somwar|सोमवार|मंडे|திங்கள்|திங்கட்", "giu"),
  words("tuesday|tue|tues|mangalvar|mangalwar|मंगलवार|செவ்வாய்", "giu"),
  words("wednesday|wed|budhvar|budhwar|बुधवार|புதன்", "giu"),
  words("thursday|thu|thurs|guruvar|guruwar|गुरुवार|बृहस्पतिवार|வியாழன்|வியாழக்", "giu"),
  words("friday|fri|shukravar|shukrawar|शुक्रवार|வெள்ளி", "giu"),
  words("saturday|sat|shanivar|shaniwar|शनिवार|சனி", "giu"),
];
const SLOTS = [
  [words("morning|mrng|subah|subha|savere|सुबह|सवेरे|காலை|காலையில்|kaalai|kalai|kaalaila", "giu"), "morning"],
  [
    words("afternoon|noon|dopahar|dopaher|dophar|dupahar|दोपहर|மதிய|பிற்பகல|மத்தியான|madhiyam|mathiyam", "giu"),
    "afternoon",
  ],
  [
    words(
      "evening|evng|night|tonight|shaam|sham|raat|शाम|सायं|रात|மாலை|சாயங்கால|இரவு|maalai|malai|saayangaalam",
      "giu",
    ),
    "evening",
  ],
];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const PAST = words("tha|thi|thaa|था|थी|थे|थीं|was|were|wasn't|weren't|yesterday|missed|வில்லை|இருந்தேன்");
const NEG_AFTER =
  /^\s*(?:ko|को|mein|में|ke liye)?\s*(?:nahi|nahin|nai|mat|नहीं|नही|मत|வேண்டாம்|முடியாது|is not|isn't|won't|doesn't|not possible|no\b)/iu;
const NEG_BEFORE =
  /(?:\bnot|\bexcept|\bcan't do|\bdon't come|\binstead of|\brather than)\s*(?:on|in|the)?\s*$/iu;

/** Finds mentions that are neither negated nor part of a remark about the past. */
function live(text, clauses, m) {
  const at = m.index,
    end = at + m[0].length;
  if (NEG_AFTER.test(text.slice(end)) || NEG_BEFORE.test(text.slice(0, at))) return null;
  if (clauses.find((c) => at >= c.start && at < c.end)?.past) return null;
  return { at, end };
}

export function parseSchedule(raw, now) {
  const text = norm(raw)
    .replace(/\b(?:before|by) (?:noon|lunch|12)\b|\bforenoon\b|\blunch se pehle\b/giu, "morning")
    .replace(/\b(?:after|post) ?-?(?:lunch|noon)\b|\blunch ke baad\b/giu, "afternoon")
    .replace(
      /(?<![\p{L}\p{M}])(?:do|two|दो|இரண்டு|ரெண்டு)\s+(?=(?:din|days?|दिन|நாள்|நாட்கள்)(?![\p{L}\p{M}]))/giu,
      "2 ",
    )
    .replace(
      /(?<![\p{L}\p{M}])(?:teen|three|तीन|மூன்று|மூணு)\s+(?=(?:din|days?|दिन|நாள்|நாட்கள்)(?![\p{L}\p{M}]))/giu,
      "3 ",
    )
    .replace(
      /(?<![\p{L}\p{M}])(?:ek|one|एक|ஒரு)\s+(?=(?:din|day|दिन|நாள்)\s+(?:baad|later|बाद|கழித்து))/giu,
      "1 ",
    );
  const clauses = [];
  let pos = 0;
  for (const part of text.split(/([,.;।!?\n]|\s(?:but|so|lekin|isliye|toh|लेकिन|इसलिए)\s)/iu)) {
    clauses.push({ start: pos, end: pos + part.length, past: PAST.test(part) });
    pos += part.length;
  }
  const days = [];
  const add = (m, date) => {
    const h = live(text, clauses, m);
    if (h && !days.some((d) => h.at >= d.at && h.at < d.end)) days.push({ ...h, date });
  };
  let rejected = false;
  const taken = [];
  for (const [re, off] of REL)
    for (const m of text.matchAll(re)) {
      if (taken.some(([a, b]) => m.index >= a && m.index < b)) continue;
      taken.push([m.index, m.index + m[0].length]);
      const n = days.length;
      add(m, istDate(now, off));
      if (days.length === n) rejected = true;
    }
  for (const m of text.matchAll(
    /(?:in|after|within)?\s*(\d{1,2})\s*(?:days?|din|दिन|நாள்|நாட்கள்)(?:\s*(?:later|baad|mein|me|बाद|में|கழித்து))?/giu,
  ))
    add(m, istDate(now, Number(m[1])));
  if (words("next week|agle hafte|अगले हफ्ते|अगले सप्ताह|அடுத்த வாரம்|next month|agle mahine").test(text))
    return { problem: "too_far", mentioned: true, slot: pickSlot(text, clauses) };
  WEEK.forEach((re, dow) => {
    for (const m of text.matchAll(re)) {
      const today = weekday(istDate(now));
      add(m, istDate(now, (dow - today + 7) % 7));
    }
  });
  const year = Number(istDate(now).slice(0, 4));
  const calendar = (m, d, mo) => {
    if (d < 1 || d > 31 || mo < 1 || mo > 12) return;
    let iso = `${year}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (Number.isNaN(Date.parse(iso)) || new Date(iso).getUTCDate() !== d) return;
    if (dayDiff(iso, now) < -180) iso = `${year + 1}${iso.slice(4)}`;
    add(m, iso);
  };
  for (const m of text.matchAll(
    /(?<!\d)(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/giu,
  ))
    calendar(m, Number(m[1]), MONTHS.indexOf(m[2].toLowerCase()) + 1);
  for (const m of text.matchAll(
    /(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?!\d)/giu,
  ))
    calendar(m, Number(m[1]), MONTHS.indexOf(m[0].slice(0, 3).toLowerCase()) + 1);
  for (const m of text.matchAll(/(?<![\d/-])(\d{1,2})[/-](\d{1,2})(?:[/-]\d{2,4})?(?![\d/-])/gu))
    calendar(m, Number(m[1]), Number(m[2]));
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})(?:st|nd|rd|th)?\s*(?:tarikh|tareekh|तारीख|தேதி)/giu))
    calendar(m, Number(m[1]), Number(istDate(now).slice(5, 7)));

  for (const m of text.matchAll(
    /(?:\b(?:on|by)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b(?!\s*(?:floor|street|cross|main|block|lane|phase|stage|sector|avenue|road))|\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:morning|afternoon|evening|ko)\b)/giu,
  )) {
    const d = Number(m[1] ?? m[2]),
      t = istDate(now);
    calendar(m, d, d < Number(t.slice(8)) ? (Number(t.slice(5, 7)) % 12) + 1 : Number(t.slice(5, 7)));
  }

  if (!hasHouseWord(text))
    for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)\b/giu)) {
      const d = Number(m[1]),
        t = istDate(now);
      calendar(m, d, d < Number(t.slice(8)) ? (Number(t.slice(5, 7)) % 12) + 1 : Number(t.slice(5, 7)));
    }

  // "Any time" is an answer. Offer the middle of the day and let the customer confirm it.
  const slot =
    pickSlot(text, clauses) ??
    (words(
      "any time|anytime|whenever|whole day|all day|full day|kabhi bhi|din bhar|poora din|कभी भी|पूरे दिन|எப்போது வேண்டுமானாலும்|எப்ப வேணா",
    ).test(text)
      ? "afternoon"
      : undefined);
  const uniq = [...new Set(days.sort((a, b) => a.at - b.at).map((d) => d.date))];
  const either = words("or|ya|या|அல்லது").test(text);
  const date = uniq.length > 1 && either ? undefined : uniq.at(-1);
  const mentioned = Boolean(date || slot || uniq.length || rejected);
  if (!date) return { slot, mentioned };
  const problem = checkDate(date, slot, now);
  return problem ? { slot, problem, mentioned } : { date, slot, mentioned };
}

function pickSlot(text, clauses) {
  const hits = [];
  for (const [re, slot] of SLOTS)
    for (const m of text.matchAll(re)) {
      const h = live(text, clauses, m);
      if (h) hits.push({ at: h.at, slot });
    }
  const found = [...new Set(hits.sort((a, b) => a.at - b.at).map((h) => h.slot))];
  if (found.length > 1 && words("or|ya|या|அல்லது").test(text)) return undefined;
  if (found.length) return found.at(-1);
  const t = text.match(/(?<!\d)(\d{1,2})(?:[:.]\d{2})?\s*(am|pm|a\.m|p\.m|baje|o'?clock|बजे|மணி)/iu);
  // "After 4" with no unit still means a time of day.
  if (!t) {
    const a = text.match(
        /\b(?:after|around|at)\s+(\d{1,2})(?!\d|\s*(?:days?|din|weeks?|th|st|nd|rd|[/-]))/iu,
      ),
      n = Number(a?.[1]);
    return !a || n < 1 || n > 21
      ? undefined
      : n >= 8 && n < 12
        ? "morning"
        : n === 12 || n < 4 || (n > 12 && n < 16)
          ? "afternoon"
          : "evening";
  }
  let h = Number(t[1]);
  const unit = t[2].toLowerCase();
  if (h > 23) return undefined;
  if (unit.startsWith("p") && h < 12) h += 12;
  else if (!unit.startsWith("a") && h >= 1 && h <= 7) h += 12;
  return h < 12 ? "morning" : h < 16 ? "afternoon" : "evening";
}
