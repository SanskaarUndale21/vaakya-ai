export const LANGS = ["kn", "hi", "mr", "en"] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_LABEL: Record<Lang, string> = {
  kn: "Kannada",
  hi: "Hindi",
  mr: "Marathi",
  en: "English",
};

export type PerLang<T> = Partial<Record<Lang, T>>;

export type ExerciseType = "warmup" | "naming" | "repetition" | "completion";

export type NamingContent = {
  prompt: PerLang<string>;
  semanticCue: PerLang<string>;
  phonemicCue: PerLang<string>;
  modelAnswer: PerLang<string>;
  accepted: PerLang<string[]>;
  related: string[];
};

/** Completion shares the naming shape; `stem` is the half-sentence the patient finishes. */
export type CompletionContent = Omit<NamingContent, "prompt"> & { stem: PerLang<string> };

export type RepetitionContent = {
  phrase: PerLang<string>;
};

export type WarmupKind = "count" | "days" | "greeting" | "name";
export type WarmupContent = {
  kind: WarmupKind;
  prompt: PerLang<string>;
  /** Ordered sequence (count/days) or accepted greetings, per language. */
  sequence?: PerLang<string[]>;
};

export type ItemContent = NamingContent | CompletionContent | RepetitionContent | WarmupContent;

export type CatalogItem = {
  id: string;
  type: ExerciseType;
  category: string;
  difficulty: number;
  englishName: string;
  imageEmoji?: string;
  content: ItemContent;
  needsNativeReview: boolean;
};

export type Verdict = "correct" | "partial" | "incorrect" | "unclear" | "silence";
export type FinalScore = "correct" | "partial" | "incorrect" | "needs_review" | "skipped";

export type MatchResult = {
  verdict: Verdict;
  score: number;
  matchedAnswer?: string;
  matchedLanguage?: Lang;
  reason: string;
  /** True when the rules could not decide and an LLM judge may help. */
  needsJudge?: boolean;
};

/** Pick a per-language value with the spec's fallback chain: preferred, then Hindi, then English. */
export function pickLang<T>(map: PerLang<T> | undefined, lang: Lang): T | undefined {
  if (!map) return undefined;
  return map[lang] ?? map.hi ?? map.en ?? Object.values(map)[0];
}

/** Like pickLang but also says which language was used (needed to pick the TTS voice). */
export function pickLangEntry<T>(map: PerLang<T> | undefined, lang: Lang): [T, Lang] | undefined {
  if (!map) return undefined;
  for (const l of [lang, "hi", "en", ...LANGS] as Lang[]) {
    const v = map[l];
    if (v !== undefined) return [v, l];
  }
  return undefined;
}

export function parseLangs(json: string): Lang[] {
  try {
    const arr: unknown = JSON.parse(json);
    if (!Array.isArray(arr)) return [];
    return arr.filter((l): l is Lang => (LANGS as readonly string[]).includes(l as string));
  } catch {
    return [];
  }
}
