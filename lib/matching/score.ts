import type {
  CompletionContent,
  Lang,
  MatchResult,
  NamingContent,
  WarmupContent,
} from "@/lib/types";
import { LANGS, pickLang } from "@/lib/types";
import { MATCH_CONFIG as C } from "./config";
import { cleanTokens, isFiller, normalize, normalizeAnswer, phonetic } from "./normalize";
import { similarity, tokenWindows } from "./similarity";

type Scorable = Pick<NamingContent | CompletionContent, "accepted" | "related">;

type Best = { sim: number; answer: string; lang: Lang; prefix: boolean };

function searchLangs(windows: string[], tokens: string[], content: Scorable, langs: Lang[]): Best | null {
  let best: Best | null = null;
  for (const lang of langs) {
    for (const answer of content.accepted[lang] ?? []) {
      const target = normalizeAnswer(answer);
      if (!target) continue;
      for (const w of windows) {
        const sim = similarity(w, target);
        if (!best || sim > best.sim) best = { sim, answer, lang, prefix: false };
      }
      // First-syllable attempt ("ta… ta…" for "tawa"): short prefix of the target.
      for (const t of tokens) {
        const n = Math.min(3, t.length, target.length);
        if (n >= 2 && t.slice(0, n) === target.slice(0, n) && t.length < target.length) {
          if (!best || best.sim < C.partialThreshold) {
            best = { sim: Math.max(best?.sim ?? 0, similarity(t, target)), answer, lang, prefix: true };
          }
        }
      }
    }
  }
  return best;
}

export type ScoreOptions = {
  confidence?: number;
};

/**
 * Spec 7.2. Pure and synchronous. When the rules land on "incorrect" for a
 * longer description, `needsJudge` tells the server to ask the LLM judge.
 */
export function scoreAnswer(
  transcript: string,
  content: Scorable,
  knownLanguages: Lang[],
  opts: ScoreOptions = {},
): MatchResult {
  const raw = transcript.trim();
  if (!raw) return { verdict: "silence", score: 0, reason: "no speech" };

  const keep = new Set(
    Object.values(content.accepted).flat().flatMap((a) => cleanTokens(a ?? "")),
  );
  const tokens = normalize(raw, undefined, keep);
  if (!tokens.length) {
    if (opts.confidence !== undefined && opts.confidence < C.lowConfidence) {
      return { verdict: "unclear", score: 0, reason: "speech not clear enough to score" };
    }
    return { verdict: "silence", score: 0, reason: "only filler sounds" };
  }

  // Join raw tokens before folding so split syllables ("ta wa") fold like one word.
  const rawTokens = cleanTokens(raw).filter((t) => !isFiller(t, keep));
  const windows = tokenWindows(rawTokens, C.maxWindow).map(phonetic);
  const primary: Lang[] = Array.from(new Set<Lang>([...knownLanguages, "en"]));
  const others = LANGS.filter((l) => !primary.includes(l));

  let result: MatchResult;
  const best = searchLangs(windows, tokens, content, primary);

  if (best && best.sim >= C.correctThreshold) {
    result = {
      verdict: "correct", score: best.sim, matchedAnswer: best.answer, matchedLanguage: best.lang,
      reason: `matched "${best.answer}" (${best.lang})`,
    };
  } else {
    const alt = searchLangs(windows, tokens, content, others);
    if (alt && alt.sim >= C.correctThreshold) {
      result = {
        verdict: "correct", score: alt.sim, matchedAnswer: alt.answer, matchedLanguage: alt.lang,
        reason: `answered in unlisted language (${alt.lang}): "${alt.answer}"`,
      };
    } else if (best && best.sim >= C.partialThreshold) {
      result = {
        verdict: "partial", score: best.sim, matchedAnswer: best.answer, matchedLanguage: best.lang,
        reason: `near-miss sound for "${best.answer}"`,
      };
    } else if (best?.prefix) {
      result = {
        verdict: "partial", score: Math.max(best.sim, C.partialThreshold * 0.9), matchedAnswer: best.answer,
        matchedLanguage: best.lang, reason: `first syllable of "${best.answer}"`,
      };
    } else {
      const related = bestRelated(tokens, content.related);
      if (related && related.sim >= C.relatedThreshold) {
        result = {
          verdict: "partial", score: 0.5, matchedAnswer: related.word,
          reason: `related word "${related.word}"`,
        };
      } else {
        result = {
          verdict: "incorrect", score: best?.sim ?? 0,
          reason: "no match with accepted or related words",
          needsJudge: tokens.length >= C.judgeMinTokens,
        };
      }
    }
  }

  if (opts.confidence !== undefined && opts.confidence < C.lowConfidence && result.verdict !== "correct") {
    return { verdict: "unclear", score: result.score, reason: `low STT confidence (${opts.confidence.toFixed(2)})` };
  }
  return result;
}

function bestRelated(tokens: string[], related: string[]): { word: string; sim: number } | null {
  let best: { word: string; sim: number } | null = null;
  for (const word of related) {
    const target = normalizeAnswer(word);
    for (const t of tokens) {
      const sim = similarity(t, target);
      if (!best || sim > best.sim) best = { word, sim };
    }
  }
  return best;
}

/** Spec 7.3: share of target words heard (any order). */
export function scoreRepetition(transcript: string, targetPhrase: string, opts: ScoreOptions = {}): MatchResult {
  const raw = transcript.trim();
  if (!raw) return { verdict: "silence", score: 0, reason: "no speech" };
  const targetTokens = cleanTokens(targetPhrase).map(phonetic);
  const tokens = normalize(raw, undefined, new Set(cleanTokens(targetPhrase)));
  if (!tokens.length) {
    if (opts.confidence !== undefined && opts.confidence < C.lowConfidence) {
      return { verdict: "unclear", score: 0, reason: "speech not clear enough to score" };
    }
    return { verdict: "silence", score: 0, reason: "only filler sounds" };
  }
  const matched = targetTokens.filter((t) => tokens.some((s) => similarity(s, t) >= C.repetitionWordThreshold));
  const score = targetTokens.length ? matched.length / targetTokens.length : 0;
  const verdict = score >= C.repetitionCorrect ? "correct" : score >= C.repetitionPartial ? "partial" : "incorrect";
  const result: MatchResult = {
    verdict, score, matchedAnswer: targetPhrase,
    reason: `${matched.length} of ${targetTokens.length} words repeated`,
  };
  if (opts.confidence !== undefined && opts.confidence < C.lowConfidence && verdict !== "correct") {
    return { verdict: "unclear", score, reason: `low STT confidence (${opts.confidence.toFixed(2)})` };
  }
  return result;
}

/** Count how many sequence words appear in order (greedy subsequence match). */
function inOrderMatches(tokens: string[], sequence: string[]): number {
  const seq = sequence.map(normalizeAnswer);
  let pos = 0;
  let count = 0;
  for (const target of seq) {
    for (let i = pos; i < tokens.length; i++) {
      if (similarity(tokens[i], target) >= C.warmupWordThreshold) {
        count++;
        pos = i + 1;
        break;
      }
    }
  }
  return count;
}

/** Warm-up scoring. The engine praises regardless; the score is for the therapist. */
export function scoreWarmup(
  transcript: string,
  content: WarmupContent,
  patientFirstName: string,
  opts: ScoreOptions = {},
): MatchResult {
  const raw = transcript.trim();
  if (!raw) return { verdict: "silence", score: 0, reason: "no speech" };
  const tokens = normalize(raw);
  if (!tokens.length) {
    return opts.confidence !== undefined && opts.confidence < C.lowConfidence
      ? { verdict: "unclear", score: 0, reason: "speech not clear enough" }
      : { verdict: "silence", score: 0, reason: "only filler sounds" };
  }

  if (content.kind === "name") {
    const target = normalizeAnswer(patientFirstName);
    const sim = Math.max(...tokens.map((t) => similarity(t, target)));
    return sim >= C.nameThreshold
      ? { verdict: "correct", score: sim, matchedAnswer: patientFirstName, reason: "said own name" }
      : { verdict: "partial", score: sim, reason: "name not clearly matched" };
  }

  const seqs = Object.entries(content.sequence ?? {}) as [Lang, string[]][];
  if (content.kind === "greeting") {
    const windows = tokenWindows(tokens, 2);
    for (const [lang, greetings] of seqs) {
      for (const g of greetings) {
        const target = normalizeAnswer(g);
        if (windows.some((w) => similarity(w, target) >= C.warmupWordThreshold)) {
          return { verdict: "correct", score: 1, matchedAnswer: g, matchedLanguage: lang, reason: "greeted back" };
        }
      }
    }
    return { verdict: "partial", score: 0.3, reason: "attempted reply" };
  }

  let best = { lang: "en" as Lang, frac: 0 };
  for (const [lang, seq] of seqs) {
    const frac = inOrderMatches(tokens, seq) / seq.length;
    if (frac > best.frac) best = { lang, frac };
  }
  const verdict = best.frac >= 0.8 ? "correct" : best.frac >= 0.4 ? "partial" : "incorrect";
  return {
    verdict, score: best.frac, matchedLanguage: best.lang,
    reason: `${Math.round(best.frac * 100)}% of the sequence recognised`,
  };
}

/** English-ish label for prompts to the LLM judge. */
export function acceptedSummary(content: Scorable): string {
  return Object.entries(content.accepted)
    .map(([lang, list]) => `${lang}: ${(list ?? []).join(", ")}`)
    .join("; ");
}

export { pickLang };
