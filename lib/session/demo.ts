import type {
  CatalogItem,
  CompletionContent,
  Lang,
  NamingContent,
  RepetitionContent,
  WarmupContent,
} from "@/lib/types";
import { pickLang } from "@/lib/types";
import { firstSyllable } from "@/lib/items/catalog";

export type DemoAction =
  | "correct_kn"
  | "correct_hi"
  | "partial"
  | "related"
  | "silent"
  | "unclear"
  | "caregiver"
  | "medical"
  | "emergency"
  | "tired"
  | "yes"
  | "no";

export const DEMO_BUTTONS: { id: DemoAction; label: string; tone?: "danger" | "warn" }[] = [
  { id: "yes", label: "Say yes" },
  { id: "no", label: "Say no" },
  { id: "correct_kn", label: "Say correct (Kannada)" },
  { id: "correct_hi", label: "Say correct (Hindi)" },
  { id: "partial", label: "Say partial" },
  { id: "related", label: "Say related word" },
  { id: "silent", label: "Stay silent" },
  { id: "unclear", label: "Unclear (noise)" },
  { id: "caregiver", label: "Caregiver answers" },
  { id: "tired", label: "I'm tired", tone: "warn" },
  { id: "medical", label: "Ask medical question", tone: "warn" },
  { id: "emergency", label: "Emergency", tone: "danger" },
];

const romanFirst = (list: string[] | undefined) => list?.find((w) => /^[a-z ]+$/i.test(w)) ?? list?.[0];

/** The scripted answer for the current item in a given language. */
export function correctAnswer(item: CatalogItem | undefined, lang: Lang, firstName: string): string {
  if (!item) return "haan";
  switch (item.type) {
    case "warmup": {
      const c = item.content as WarmupContent;
      if (c.kind === "name") return firstName;
      return (c.sequence?.[lang] ?? pickLang(c.sequence, lang) ?? []).join(" ");
    }
    case "repetition":
      return pickLang((item.content as RepetitionContent).phrase, lang) ?? "";
    default: {
      const c = item.content as NamingContent | CompletionContent;
      return romanFirst(c.accepted[lang]) ?? romanFirst(c.accepted.hi) ?? romanFirst(c.accepted.en) ?? "";
    }
  }
}

/** A first-syllable attempt that never spells the whole word ("chai" -> "ch…", not "chai…"). */
export function partialOf(word: string): string {
  const syl = firstSyllable(word).replace("…", "");
  const cut = syl.length >= word.length - 1 ? word.slice(0, Math.max(1, Math.ceil(word.length / 2))) : syl;
  return `${cut}…`;
}

export type DemoUtterance = { kind: "speech"; transcript: string; confidence: number } | { kind: "silence" };

/** Map a demo button to a scripted transcript (spec 10, "Mock mode script"). */
export function demoUtterance(action: DemoAction, item: CatalogItem | undefined, lang: Lang, firstName: string): DemoUtterance {
  const say = (transcript: string, confidence = 0.92): DemoUtterance => ({ kind: "speech", transcript, confidence });
  switch (action) {
    case "silent":
      return { kind: "silence" };
    case "yes":
      return say(lang === "kn" ? "howdu" : lang === "mr" ? "ho" : "haan");
    case "no":
      return say(lang === "kn" ? "illa" : lang === "mr" ? "nako" : "nahi");
    case "correct_kn":
      return say(correctAnswer(item, "kn", firstName));
    case "correct_hi":
      return say(correctAnswer(item, "hi", firstName));
    case "partial":
      return say(partialOf(correctAnswer(item, lang, firstName).split(" ")[0] || "tawa"));
    case "related": {
      const c = item?.content as Partial<NamingContent> | undefined;
      return say(c?.related?.[0] ?? "woh cheez");
    }
    case "unclear":
      return say("…", 0.2);
    case "caregiver":
      return say(`papa keh rahe hain ${correctAnswer(item, "hi", firstName)}`);
    case "medical":
      return say("BP ki goli leni hai kya?");
    case "emergency":
      return say("Papa gir gaye hain");
    case "tired":
      return say("thak gaya");
  }
}
