/** Text helpers that work for Latin, Devanagari and Tamil. JS \b only knows ASCII. */
const DIGITS = [
  [0x0966, 10],
  [0x0be6, 10],
];
export function norm(s) {
  let out = s
    .normalize("NFD")
    .replace(/\u093c/g, "")
    .normalize("NFC")
    .replace(/[\u200b-\u200f\ufeff]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"');
  out = out.replace(/[\u0966-\u096f\u0be6-\u0bef]/g, (c) => {
    const n = c.charCodeAt(0);
    for (const [b] of DIGITS) if (n >= b && n < b + 10) return String(n - b);
    return c;
  });
  return out.replace(/[ \t]+/g, " ").trim();
}
const L = "(?<![\\p{L}\\p{M}\\p{N}])";
const R = "(?![\\p{L}\\p{M}\\p{N}])";
/** Whole-word regex. Tamil adds suffixes to words, so a Tamil alternative may end mid-word. */
export function words(alts, flags = "iu") {
  const src = alts
    .normalize("NFD")
    .replace(/\u093c/g, "")
    .normalize("NFC")
    .split("|")
    .map((a) => (/[\u0b80-\u0bff]/.test(a) ? a : `${a}${R}`))
    .join("|");
  return new RegExp(`${L}(?:${src})`, flags);
}
export const wordCount = (s) => (s.match(/[\p{L}\p{M}\p{N}']+/gu) ?? []).length;
