import { scoreAnswer, scoreRepetition, scoreWarmup } from "@/lib/matching/score";
import type {
  CatalogItem,
  CompletionContent,
  Lang,
  MatchResult,
  NamingContent,
  RepetitionContent,
  WarmupContent,
} from "@/lib/types";
import { pickLang } from "@/lib/types";

export type ScoreContext = {
  lang: Lang;
  knownLanguages: Lang[];
  firstName: string;
  confidence?: number;
};

/** Pick the right pure scorer for an item. Shared by the engine and the /turn route. */
export function scoreForItem(item: CatalogItem, transcript: string, ctx: ScoreContext): MatchResult {
  const opts = { confidence: ctx.confidence };
  switch (item.type) {
    case "warmup":
      return scoreWarmup(transcript, item.content as WarmupContent, ctx.firstName, opts);
    case "repetition": {
      const phrase = pickLang((item.content as RepetitionContent).phrase, ctx.lang) ?? "";
      return scoreRepetition(transcript, phrase, opts);
    }
    default:
      return scoreAnswer(transcript, item.content as NamingContent | CompletionContent, ctx.knownLanguages, opts);
  }
}
