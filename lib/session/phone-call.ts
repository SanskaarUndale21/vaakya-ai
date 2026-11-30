/**
 * Phone practice calls run by a Sarvam Voice Agent. The agent holds the conversation on the phone line;
 * this module builds what the agent needs (variables) and turns the finished call transcript back into
 * attempts and safety flags with the same rules the web and app use. Pure: no I/O, unit-tested.
 */
import { detectIntent } from "@/lib/intents";
import { scoreForItem, type ScoreContext } from "@/lib/session/scoring";
import type { FlagRecord } from "@/lib/session/engine";
import {
  pickLang,
  type CatalogItem,
  type CompletionContent,
  type FinalScore,
  type Lang,
  type NamingContent,
  type RepetitionContent,
} from "@/lib/types";

export const LANG_NAME: Record<Lang, string> = { kn: "Kannada", hi: "Hindi", mr: "Marathi", en: "English" };

export type CallLine = { role: "agent" | "user"; text: string };

/** "9876543210" / "098765 43210" / "+91 98765-43210" -> "+919876543210". Null if it is not a usable number. */
export function toE164India(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const plus = raw.trim().startsWith("+");
  const digits = raw.replace(/\D/g, "");
  if (plus && digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  const local = digits.replace(/^0+/, "");
  if (local.length === 10) return `+91${local}`;
  if (local.length === 12 && local.startsWith("91")) return `+${local}`;
  return null;
}

function itemLine(item: CatalogItem, lang: Lang, known: Lang[], i: number): string {
  if (item.type === "repetition") {
    return `${i}. Repeat after me: "${pickLang((item.content as RepetitionContent).phrase, lang)}"`;
  }
  const c = item.content as NamingContent | CompletionContent;
  const answers = known.map((l) => `${LANG_NAME[l]}: ${(c.accepted[l] ?? []).slice(0, 3).join(" / ") || "-"}`).join("; ");
  const prompt =
    item.type === "completion"
      ? `Complete the phrase "${pickLang((c as CompletionContent).stem, lang)}"`
      : `Name the object: ${item.englishName} (describe it, the patient cannot see a picture on the phone)`;
  const hint = pickLang(c.semanticCue, lang);
  const sound = pickLang(c.phonemicCue, lang);
  return `${i}. ${prompt}. Accept: ${answers}.${hint ? ` Meaning hint: ${hint}.` : ""}${sound ? ` First-sound hint: ${sound}.` : ""}`;
}

/** Variables handed to the Sarvam agent ({{patient_name}}, {{items}} ... in its instruction). */
export function agentVariables(opts: {
  honorificName: string;
  caregiverName: string | null;
  lang: Lang;
  known: Lang[];
  items: CatalogItem[];
  maxMinutes: number;
}): Record<string, string> {
  const exercises = opts.items.filter((it) => it.type !== "warmup");
  return {
    patient_name: opts.honorificName,
    caregiver_name: opts.caregiverName ?? "",
    language: LANG_NAME[opts.lang],
    known_languages: opts.known.map((l) => LANG_NAME[l]).join(", "),
    item_count: String(exercises.length),
    items: exercises.map((it, i) => itemLine(it, opts.lang, opts.known, i + 1)).join("\n"),
    max_minutes: String(opts.maxMinutes),
  };
}

export type CallAttempt = {
  itemId: string;
  exerciseType: CatalogItem["type"];
  finalScore: FinalScore;
  turn: { aiSaid: string; transcriptRaw: string | null; verdict: string; matchScore: number | null; matchedAnswer: string | null; matchedLanguage: string | null; intent: string | null };
};

const RANK: Record<string, number> = { correct: 3, partial: 2, incorrect: 1, unclear: 0, silence: 0 };

/**
 * Score a finished call. For each exercise item, the best matching patient utterance decides the score.
 * Items with no recognisable attempt are "skipped" (not counted): the agent may not have reached them,
 * and the therapist sees the full transcript to override.
 */
export function analyzeCall(lines: CallLine[], items: CatalogItem[], ctx: ScoreContext): { attempts: CallAttempt[]; flags: FlagRecord[] } {
  const user = lines.filter((l) => l.role === "user" && l.text.trim());
  const flags: FlagRecord[] = [];
  for (const u of user) {
    const { intent } = detectIntent(u.text);
    if (intent === "emergency" && !flags.some((f) => f.type === "red_flag")) {
      flags.push({ type: "red_flag", severity: "high", message: `Possible emergency said on the phone call: "${u.text}"`, transcript: u.text });
    } else if (intent === "medical_question") {
      flags.push({ type: "medical_question", severity: "medium", message: `Medical question on the phone call: "${u.text}"`, transcript: u.text });
    }
  }

  const attempts: CallAttempt[] = items
    .filter((it) => it.type !== "warmup")
    .map((item) => {
      let best: { text: string; verdict: string; score: number; answer?: string; lang?: string } | null = null;
      for (const u of user) {
        if (detectIntent(u.text).intent !== "answer" && detectIntent(u.text).intent !== "caregiver_answering") continue;
        const m = scoreForItem(item, u.text, ctx);
        if (!best || RANK[m.verdict] > RANK[best.verdict] || (RANK[m.verdict] === RANK[best.verdict] && m.score > best.score)) {
          best = { text: u.text, verdict: m.verdict, score: m.score, answer: m.matchedAnswer, lang: m.matchedLanguage };
        }
      }
      const hit = best && (best.verdict === "correct" || best.verdict === "partial") ? best : null;
      return {
        itemId: item.id,
        exerciseType: item.type,
        finalScore: hit ? (hit.verdict as FinalScore) : "skipped",
        turn: {
          aiSaid: "(phone call, see call transcript)",
          transcriptRaw: hit?.text ?? null,
          verdict: hit?.verdict ?? "unclear",
          matchScore: hit?.score ?? null,
          matchedAnswer: hit?.answer ?? null,
          matchedLanguage: hit?.lang ?? null,
          intent: "answer",
        },
      };
    });
  return { attempts, flags };
}
