import { transliterate } from "./transliterate";

const FILLER_RE = /^(u+m+|h+m+|m+|a+|a+h+|u+h+|e+r+|e+h+|accha|achha|acha|haan|han|matlab|andre|aah)$/;

/** Lowercase, transliterate, strip punctuation. No phonetic folding yet. */
export function cleanTokens(text: string): string[] {
  const latin = transliterate(text.trim().toLowerCase());
  return latin
    .replace(/[….,!?;:'"()\[\]{}\-_/\\|*~`@#$%^&+=<>]/g, " ")
    .replace(/[0-9]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export function isFiller(token: string, keep?: Set<string>): boolean {
  if (keep?.has(token)) return false;
  return FILLER_RE.test(token);
}

/**
 * Fold Indian spelling and pronunciation variants together so "thava", "tava",
 * "tawa" and तवा all land on the same string.
 */
export function phonetic(token: string): string {
  let t = token;
  t = t.replace(/chh/g, "ch");
  t = t.replace(/kh/g, "k").replace(/gh/g, "g").replace(/jh/g, "j");
  t = t.replace(/th/g, "t").replace(/dh/g, "d").replace(/ph/g, "p").replace(/bh/g, "b");
  t = t.replace(/f/g, "p").replace(/q/g, "k");
  t = t.replace(/c(?!h)/g, "k");
  t = t.replace(/w/g, "v").replace(/z/g, "j").replace(/sh/g, "s");
  t = t.replace(/ee/g, "i").replace(/oo/g, "u").replace(/aa/g, "a");
  t = t.replace(/ai/g, "e").replace(/au/g, "o");
  t = t.replace(/([a-z])\1+/g, "$1");
  if (t.length > 3 && /[au]$/.test(t)) t = t.slice(0, -1);
  return t;
}

/**
 * Spec 7.1: tokens after transliteration, filler removal and phonetic folding.
 * `keep` lists raw tokens that must survive filler removal (e.g. "haan" when it
 * is the expected answer).
 */
export function normalize(text: string, _lang?: string, keep?: Set<string>): string[] {
  return cleanTokens(text)
    .filter((t) => !isFiller(t, keep))
    .map(phonetic)
    .filter(Boolean);
}

/** Normalize an accepted answer to one comparison string (spaces removed so "auto rickshaw" ~ "autorickshaw"). */
export function normalizeAnswer(answer: string): string {
  return cleanTokens(answer).map(phonetic).join("");
}
