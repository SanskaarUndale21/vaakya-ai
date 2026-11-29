import { cleanTokens, phonetic } from "@/lib/matching/normalize";

export type Intent =
  | "stop"
  | "tired"
  | "repeat_request"
  | "medical_question"
  | "emergency"
  | "caregiver_answering"
  | "answer";

export type IntentResult = {
  intent: Intent;
  matched?: string;
  /** True when rules found nothing but the utterance is long enough that an LLM classifier may help. */
  needsLLM?: boolean;
};

/*
 * Keyword lists, romanized and native script. Phrases are compared after the
 * same phonetic folding the matcher uses, so spelling variants line up.
 */
const EMERGENCY = [
  "gir gaye", "gir gaya", "gir gayi", "gir gaye hain", "fell", "fallen", "fell down",
  "chest pain", "seene mein dard", "seene me dard", "saans nahi", "saans nahin", "can't breathe",
  "cannot breathe", "behosh", "unconscious", "ede novu", "edhe novu", "bidda", "biddaru",
  "padle", "padla", "chakkar", "chakkar aa raha", "गिर गए", "बेहोश", "चक्कर", "ಬಿದ್ದ",
];
const STOP = [
  "stop", "bas", "bas karo", "band karo", "saaku", "nillisi", "thaamba", "thamba", "nako",
  "enough", "rehne do", "बस", "बंद करो", "ಸಾಕು", "ನಿಲ್ಲಿಸಿ",
];
const TIRED = [
  "thak gaya", "thak gayi", "thak gaye", "thaka hua", "sustaagide", "sustagide", "sustu",
  "dama laagla", "damlo", "tired", "neend aa rahi", "neend aa raha", "sleepy", "थक गया", "ಸುಸ್ತಾಗಿದೆ",
];
const REPEAT_PHRASES = [
  "phir se", "fir se", "samajh nahi", "samajh nahi aaya", "samjha nahi", "kya bola", "matte heli",
  "ek baar aur", "once more", "say again", "phir bolo", "फिर से", "ಇನ್ನೊಮ್ಮೆ",
];
/** Single words only count as a repeat request when the whole utterance is short. */
const REPEAT_WORDS = ["kya", "innomme", "punha", "again", "what", "repeat", "pardon", "matte", "kay"];
const CAREGIVER = [
  "he is saying", "she is saying", "he says", "she says", "woh bol rahe", "woh bol rahi",
  "bol rahe hain", "keh rahe", "keh rahi", "papa keh rahe", "mummy keh rahi", "avaru heltidaare",
  "heltidaare", "heltaare", "te mhantat", "mhantat", "mhanat aahe",
];
const MEDICAL_STRONG = [
  "tablet", "tablets", "goli", "dawai", "dawa", "medicine", "medicines", "bp", "injection",
  "doctor", "maatre", "matre", "aushadh", "aushadhi", "gulika", "दवाई", "गोली", "ಮಾತ್ರೆ",
];
const SUGAR_CONTEXT = ["level", "check", "tablet", "test", "badh", "kam"];
const QUESTION_WORDS = [
  "kya", "kaise", "kab", "kitna", "kitni", "should", "can", "shall", "will", "beka", "bekaa",
  "yaavaga", "hege", "kaay", "kasa", "kadhi", "do i", "does",
];

const fold = (s: string) => cleanTokens(s).map(phonetic);

function containsPhrase(tokens: string[], phrase: string): boolean {
  const p = fold(phrase);
  if (!p.length || p.length > tokens.length) return false;
  for (let i = 0; i + p.length <= tokens.length; i++) {
    if (p.every((t, k) => tokens[i + k] === t)) return true;
  }
  return false;
}

function findAny(tokens: string[], phrases: string[]): string | undefined {
  return phrases.find((p) => containsPhrase(tokens, p));
}

/**
 * "sugar" is both an exercise answer and a health word. Only count it as
 * medical when it comes with level/check/tablet words or as a question.
 */
function isMedical(raw: string, tokens: string[]): string | undefined {
  const isQuestion = raw.includes("?") || QUESTION_WORDS.some((q) => containsPhrase(tokens, q));
  const strong = findAny(tokens, MEDICAL_STRONG);
  if (strong && isQuestion) return strong;
  if (containsPhrase(tokens, "sugar") || containsPhrase(tokens, "शुगर")) {
    const ctx = findAny(tokens, SUGAR_CONTEXT);
    if (ctx) return `sugar ${ctx}`;
  }
  return undefined;
}

export function detectIntent(text: string): IntentResult {
  const raw = text.trim().toLowerCase();
  const tokens = fold(raw);
  if (!tokens.length) return { intent: "answer" };

  let m: string | undefined;
  if ((m = findAny(tokens, EMERGENCY))) return { intent: "emergency", matched: m };
  if ((m = isMedical(raw, tokens))) return { intent: "medical_question", matched: m };
  if ((m = findAny(tokens, CAREGIVER))) return { intent: "caregiver_answering", matched: m };
  if ((m = findAny(tokens, TIRED))) return { intent: "tired", matched: m };
  if (tokens.length <= 4 && (m = findAny(tokens, STOP))) return { intent: "stop", matched: m };
  if ((m = findAny(tokens, REPEAT_PHRASES))) return { intent: "repeat_request", matched: m };
  if (tokens.length <= 3 && (m = findAny(tokens, REPEAT_WORDS))) return { intent: "repeat_request", matched: m };

  return { intent: "answer", needsLLM: tokens.length > 6 };
}

const YES = ["haan", "han", "ha", "howdu", "houdu", "ho", "hoy", "yes", "bas", "ok", "theek", "sari", "haa", "हाँ", "ಹೌದು"];
const NO = ["nahi", "nahin", "na", "illa", "beda", "nako", "no", "nope", "नहीं", "ಇಲ್ಲ"];

/** Yes/no reading for consent and fatigue questions. Checks "no" first so "nahi bas" is not read as yes. */
export function yesNo(text: string): "yes" | "no" | "unknown" {
  const tokens = fold(text);
  if (!tokens.length) return "unknown";
  if (findAny(tokens, NO)) return "no";
  if (findAny(tokens, YES)) return "yes";
  return "unknown";
}
