/**
 * Minimal ITRANS-like transliteration for Devanagari and Kannada into Latin.
 * Hand-written on purpose: transliteration packages either pull in large
 * dictionaries or do not handle Kannada. Output only needs to be consistent
 * with how STT romanizes, because normalize() flattens spelling afterwards.
 */

type ScriptMap = {
  vowels: Record<string, string>;
  matras: Record<string, string>;
  consonants: Record<string, string>;
  virama: string;
  anusvara: string;
  chandrabindu?: string;
  visarga: string;
  nukta?: string;
};

const DEVANAGARI: ScriptMap = {
  vowels: {
    "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ऋ": "ri",
    "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ऍ": "e",
  },
  matras: {
    "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri",
    "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
  },
  consonants: {
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n",
    "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
    "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
    "य": "y", "र": "r", "ल": "l", "ळ": "l", "व": "v",
    "श": "sh", "ष": "sh", "स": "s", "ह": "h",
    // Precomposed nukta letters.
    "क़": "k", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "d", "ढ़": "dh", "फ़": "f", "य़": "y",
  },
  virama: "्",
  anusvara: "ं",
  chandrabindu: "ँ",
  visarga: "ः",
  nukta: "़",
};

const KANNADA: ScriptMap = {
  vowels: {
    "ಅ": "a", "ಆ": "aa", "ಇ": "i", "ಈ": "ee", "ಉ": "u", "ಊ": "oo", "ಋ": "ru",
    "ಎ": "e", "ಏ": "e", "ಐ": "ai", "ಒ": "o", "ಓ": "o", "ಔ": "au",
  },
  matras: {
    "ಾ": "aa", "ಿ": "i", "ೀ": "ee", "ು": "u", "ೂ": "oo", "ೃ": "ru",
    "ೆ": "e", "ೇ": "e", "ೈ": "ai", "ೊ": "o", "ೋ": "o", "ೌ": "au",
  },
  consonants: {
    "ಕ": "k", "ಖ": "kh", "ಗ": "g", "ಘ": "gh", "ಙ": "n",
    "ಚ": "ch", "ಛ": "chh", "ಜ": "j", "ಝ": "jh", "ಞ": "n",
    "ಟ": "t", "ಠ": "th", "ಡ": "d", "ಢ": "dh", "ಣ": "n",
    "ತ": "t", "ಥ": "th", "ದ": "d", "ಧ": "dh", "ನ": "n",
    "ಪ": "p", "ಫ": "ph", "ಬ": "b", "ಭ": "bh", "ಮ": "m",
    "ಯ": "y", "ರ": "r", "ಱ": "r", "ಲ": "l", "ಳ": "l", "ೞ": "l", "ವ": "v",
    "ಶ": "sh", "ಷ": "sh", "ಸ": "s", "ಹ": "h",
  },
  virama: "್",
  anusvara: "ಂ",
  visarga: "ಃ",
};

const NUKTA_SHIFT: Record<string, string> = { k: "k", kh: "kh", g: "g", j: "z", d: "d", dh: "dh", ph: "f", y: "y" };

const LABIAL = new Set(["p", "ph", "b", "bh", "m"]);

function transliterateScript(input: string, map: ScriptMap): string {
  const chars = Array.from(input.normalize("NFC"));
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    let cons = map.consonants[ch];
    if (cons !== undefined) {
      if (map.nukta && chars[i + 1] === map.nukta) {
        cons = NUKTA_SHIFT[cons] ?? cons;
        i++;
      }
      const next = chars[i + 1];
      if (next === map.virama) {
        out += cons;
        i++;
      } else if (next !== undefined && map.matras[next] !== undefined) {
        out += cons + map.matras[next];
        i++;
      } else {
        out += cons + "a"; // inherent vowel; normalize() trims word-final schwa
      }
      continue;
    }
    if (map.vowels[ch] !== undefined) {
      out += map.vowels[ch];
      continue;
    }
    if (ch === map.anusvara || ch === map.chandrabindu) {
      // Anusvara takes the place of articulation of the next consonant: m before labials.
      const nextCons = map.consonants[chars[i + 1] ?? ""];
      out += nextCons && LABIAL.has(nextCons) ? "m" : "n";
      continue;
    }
    if (ch === map.visarga) {
      out += "h";
      continue;
    }
    if (ch === map.virama || ch === map.nukta) continue;
    out += ch;
  }
  return out;
}

const DEVANAGARI_RE = /[ऀ-ॿ]/;
const KANNADA_RE = /[ಀ-೿]/;

export function hasNativeScript(text: string): boolean {
  return DEVANAGARI_RE.test(text) || KANNADA_RE.test(text);
}

/** Transliterate any Devanagari or Kannada runs in `text`; Latin text passes through. */
export function transliterate(text: string): string {
  if (!hasNativeScript(text)) return text;
  return text
    .replace(/[ऀ-ॿ]+/g, (run) => transliterateScript(run, DEVANAGARI))
    .replace(/[ಀ-೿]+/g, (run) => transliterateScript(run, KANNADA));
}
