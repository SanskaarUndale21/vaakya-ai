/**
 * Session engine: a pure, deterministic state machine (spec section 10).
 * It takes events and returns the next state plus a list of actions. The UI,
 * audio code or a future telephony transport only executes those actions, in
 * order: "listen" is always the last action when input is expected.
 */
import { detectIntent, yesNo, type Intent } from "@/lib/intents";
import { line, type ScriptKey } from "@/lib/scripts";
import type {
  CatalogItem,
  CompletionContent,
  FinalScore,
  Lang,
  MatchResult,
  NamingContent,
  RepetitionContent,
  Verdict,
  WarmupContent,
} from "@/lib/types";
import { pickLangEntry } from "@/lib/types";
import { scoreForItem } from "./scoring";

export type EngineContext = {
  lang: Lang;
  knownLanguages: Lang[];
  honorificName: string;
  firstName: string;
  callTime: string;
  hintDelaySec: number;
  maxHints: number;
  sessionMaxMinutes: number;
  /** Correct count in the previous completed session, for the closing comparison. */
  previousCorrect: number | null;
  /** Average accuracy (0..1) over the last 3 completed sessions, for red-flag rules. */
  baselineAccuracy: number | null;
};

export type TurnRecord = {
  hintLevel: number;
  aiSaid: string;
  transcriptRaw: string | null;
  transcriptNorm: string | null;
  detectedLanguage: string | null;
  sttConfidence: number | null;
  matchScore: number | null;
  matchedAnswer: string | null;
  matchedLanguage: string | null;
  /** Verdict, or "meta" when the utterance was about the session rather than an answer. */
  verdict: Verdict | "meta";
  judgedBy: "rules" | "llm" | "none";
  intent: Intent | null;
  audioPath: string | null;
  responseLatencyMs: number | null;
  reason: string | null;
};

export type AttemptRecord = {
  itemId: string;
  exerciseType: CatalogItem["type"];
  hintLevelReached: number;
  finalScore: FinalScore;
  turns: TurnRecord[];
};

export type FlagRecord = {
  type: "red_flag" | "medical_question" | "caregiver_answering" | "low_audio_quality";
  severity: "high" | "medium" | "low";
  message: string;
  transcript?: string;
};

export type SessionStatus = "completed" | "ended_early" | "missed" | "red_flag";
export type EndReason = "finished" | "patient_tired" | "patient_stop" | "no_response" | "red_flag" | "error";

export type Action =
  | { type: "speak"; text: string; lang: Lang }
  | { type: "show_item"; itemId: string | null; index: number; total: number }
  | { type: "listen"; timeoutSec: number }
  | { type: "save_attempt"; attempt: AttemptRecord }
  | { type: "raise_flag"; flag: FlagRecord }
  | { type: "show_red_flag" }
  | {
      type: "end_session";
      status: SessionStatus;
      endReason: EndReason;
      activeSeconds: number;
      correctCount: number;
    };

export type Phase =
  | "IDLE"
  | "CONSENT"
  | "WARMUP"
  | "EXERCISE"
  | "FATIGUE_CHECK"
  | "RED_FLAG"
  | "ENDED";

export type SpeechResult = {
  transcript: string;
  confidence?: number;
  language?: string;
  audioPath?: string;
  latencyMs?: number;
  /** Server-side result (may include an LLM judge verdict). Computed locally when absent. */
  match?: MatchResult & { judgedBy?: "rules" | "llm" };
  intent?: Intent;
};

export type EngineEvent =
  | { type: "START"; now?: number }
  | ({ type: "SPEECH_RESULT"; now?: number } & SpeechResult)
  | { type: "SILENCE_TIMEOUT"; now?: number }
  | { type: "TTS_DONE"; now?: number }
  | { type: "USER_END_BUTTON"; now?: number }
  | { type: "ERROR"; message?: string; now?: number };

type ItemProgress = {
  hintLevel: number;
  unclearCount: number;
  caregiverRetryUsed: boolean;
  modelGiven: boolean;
  best: Verdict | null;
  correctOnlyAtModel: boolean;
  turns: TurnRecord[];
};

export type EngineState = {
  phase: Phase;
  ctx: EngineContext;
  items: CatalogItem[];
  index: number;
  item: ItemProgress;
  /** What the coach last asked, repeated on "phir se" and used as Turn.aiSaid. */
  lastAsk: { text: string; lang: Lang }[];
  attempts: AttemptRecord[];
  consentRetries: number;
  silentItemsInRow: number;
  lowConfUnclearStreak: number;
  unclearTurns: number;
  scoredTurns: number;
  caregiverFlagged: boolean;
  fatigueTimeAsked: boolean;
  fatigueResume: "item" | "next";
  praiseCounter: number;
  startedAt: number | null;
  now: number;
  status: SessionStatus | null;
  endReason: EndReason | null;
};

const VERDICT_RANK: Record<Verdict, number> = { correct: 3, partial: 2, incorrect: 1, unclear: 0, silence: 0 };

const freshItem = (): ItemProgress => ({
  hintLevel: 0,
  unclearCount: 0,
  caregiverRetryUsed: false,
  modelGiven: false,
  best: null,
  correctOnlyAtModel: false,
  turns: [],
});

export function createEngine(ctx: EngineContext, items: CatalogItem[]): EngineState {
  return {
    phase: "IDLE",
    ctx,
    items,
    index: 0,
    item: freshItem(),
    lastAsk: [],
    attempts: [],
    consentRetries: 0,
    silentItemsInRow: 0,
    lowConfUnclearStreak: 0,
    unclearTurns: 0,
    scoredTurns: 0,
    caregiverFlagged: false,
    fatigueTimeAsked: false,
    fatigueResume: "next",
    praiseCounter: 0,
    startedAt: null,
    now: 0,
    status: null,
    endReason: null,
  };
}

export function correctCount(state: EngineState): number {
  return state.attempts.filter((a) => a.exerciseType !== "warmup" && a.finalScore === "correct").length;
}

export function currentItem(state: EngineState): CatalogItem | undefined {
  return state.items[state.index];
}

/* ------------------------------------------------------------------ */

class Run {
  actions: Action[] = [];
  constructor(public s: EngineState) {}

  say(key: ScriptKey, vars: Record<string, string | number> = {}, variant = 0) {
    const { text, lang } = line(this.s.ctx.lang, key, vars, variant);
    this.actions.push({ type: "speak", text, lang });
    return { text, lang };
  }

  sayRaw(text: string, lang: Lang) {
    this.actions.push({ type: "speak", text, lang });
    return { text, lang };
  }

  /** Speak something the patient should respond to, then listen. */
  ask(...parts: { text: string; lang: Lang }[]) {
    this.s.lastAsk = parts;
    this.listen();
  }

  listen() {
    this.actions.push({ type: "listen", timeoutSec: this.s.ctx.hintDelaySec });
  }

  repeatAsk() {
    for (const p of this.s.lastAsk) this.sayRaw(p.text, p.lang);
    this.listen();
  }

  activeSeconds() {
    return this.s.startedAt === null ? 0 : Math.max(0, Math.round((this.s.now - this.s.startedAt) / 1000));
  }
}

function itemPrompt(r: Run, item: CatalogItem) {
  const lang = r.s.ctx.lang;
  switch (item.type) {
    case "warmup":
    case "naming": {
      const e = pickLangEntry((item.content as WarmupContent | NamingContent).prompt, lang);
      return r.sayRaw(e?.[0] ?? item.englishName, e?.[1] ?? "en");
    }
    case "repetition": {
      const e = pickLangEntry((item.content as RepetitionContent).phrase, lang);
      return r.say("repetitionPrompt", { phrase: e?.[0] ?? "" });
    }
    case "completion": {
      const e = pickLangEntry((item.content as CompletionContent).stem, lang);
      return r.say("completionPrompt", { stem: e?.[0] ?? "" });
    }
  }
}

function startItem(r: Run) {
  const s = r.s;
  const item = s.items[s.index];
  if (!item) return closing(r, "finished");
  s.item = freshItem();
  s.phase = item.type === "warmup" ? "WARMUP" : "EXERCISE";
  r.actions.push({ type: "show_item", itemId: item.id, index: s.index, total: s.items.length });
  r.ask(itemPrompt(r, item));
}

function finalFromBest(p: ItemProgress): FinalScore {
  if (p.best === "correct") return p.correctOnlyAtModel ? "partial" : "correct";
  if (p.best === "partial") return "partial";
  return "incorrect";
}

function saveCurrent(r: Run, finalScore: FinalScore) {
  const s = r.s;
  const item = s.items[s.index];
  if (!item) return;
  const attempt: AttemptRecord = {
    itemId: item.id,
    exerciseType: item.type,
    hintLevelReached: s.item.hintLevel,
    finalScore,
    turns: s.item.turns,
  };
  s.attempts.push(attempt);
  r.actions.push({ type: "save_attempt", attempt });
}

/** Save a half-finished item when the session stops mid-way. */
function saveInProgress(r: Run) {
  const s = r.s;
  if ((s.phase === "WARMUP" || s.phase === "EXERCISE" || s.phase === "FATIGUE_CHECK") && s.items[s.index]) {
    if (s.item.turns.length && !s.attempts.some((a) => a.itemId === s.items[s.index].id)) {
      saveCurrent(r, s.item.best && s.item.best !== "silence" && s.item.best !== "unclear" ? finalFromBest(s.item) : "skipped");
    }
  }
}

function finishItem(r: Run, finalScore: FinalScore) {
  const s = r.s;
  const allSilent = s.item.turns.length > 0 && s.item.turns.every((t) => t.verdict === "silence");
  saveCurrent(r, finalScore);
  s.silentItemsInRow = allSilent ? s.silentItemsInRow + 1 : 0;
  s.index += 1;

  if (checkAccuracyDrop(r)) return;

  const overTime = r.activeSeconds() > s.ctx.sessionMaxMinutes * 60;
  if (s.index < s.items.length && (s.silentItemsInRow >= 2 || (overTime && !s.fatigueTimeAsked))) {
    if (overTime) s.fatigueTimeAsked = true;
    return enterFatigue(r, "next");
  }
  startItem(r);
}

function enterFatigue(r: Run, resume: "item" | "next") {
  r.s.phase = "FATIGUE_CHECK";
  r.s.fatigueResume = resume;
  r.s.silentItemsInRow = 0;
  // Not an ask(): lastAsk keeps the item prompt so a "no" can re-ask it.
  r.say("fatigueAsk");
  r.listen();
}

function closing(r: Run, reason: EndReason) {
  const s = r.s;
  saveInProgress(r);
  const count = correctCount(s);
  if (reason === "no_response") {
    r.say("noResponseGoodbye");
  } else {
    const better = s.ctx.previousCorrect !== null && count > s.ctx.previousCorrect;
    const comparison = line(s.ctx.lang, better ? "comparisonBetter" : "comparisonEffort").text;
    r.say("closing", { count, comparison, time: s.ctx.callTime });
  }
  const status: SessionStatus =
    reason === "finished" ? "completed" : reason === "no_response" ? "missed" : reason === "red_flag" ? "red_flag" : "ended_early";
  endSession(r, status, reason);
}

function endSession(r: Run, status: SessionStatus, reason: EndReason) {
  const s = r.s;
  s.phase = "ENDED";
  s.status = status;
  s.endReason = reason;
  r.actions.push({
    type: "end_session",
    status,
    endReason: reason,
    activeSeconds: r.activeSeconds(),
    correctCount: correctCount(s),
  });
}

function redFlag(r: Run, transcript: string, why: string) {
  const s = r.s;
  saveInProgress(r);
  s.phase = "RED_FLAG";
  const vars = { name: s.ctx.firstName };
  const first = r.say("redFlag", vars);
  if (first.lang !== "hi") r.sayRaw(line("hi", "redFlag", vars).text, "hi");
  r.actions.push({ type: "show_red_flag" });
  r.actions.push({
    type: "raise_flag",
    flag: { type: "red_flag", severity: "high", message: why, transcript: transcript || undefined },
  });
  endSession(r, "red_flag", "red_flag");
}

/** Red-flag rule 2: sudden accuracy drop with many unclear turns. */
function checkAccuracyDrop(r: Run): boolean {
  const s = r.s;
  const scored = s.attempts.filter((a) => a.exerciseType !== "warmup");
  if (scored.length < 6 || s.ctx.baselineAccuracy === null || s.scoredTurns === 0) return false;
  const acc = scored.filter((a) => a.finalScore === "correct").length / scored.length;
  const unclearShare = s.unclearTurns / s.scoredTurns;
  if (acc < s.ctx.baselineAccuracy / 2 && unclearShare > 0.4) {
    redFlag(
      r,
      "",
      `Sudden accuracy drop: ${Math.round(acc * 100)}% vs usual ${Math.round(s.ctx.baselineAccuracy * 100)}%, ${Math.round(unclearShare * 100)}% unclear speech.`,
    );
    return true;
  }
  return false;
}

function makeTurn(s: EngineState, ev: SpeechResult | null, match: MatchResult | null, extra: Partial<TurnRecord> = {}): TurnRecord {
  return {
    hintLevel: s.item.hintLevel,
    aiSaid: s.lastAsk.map((p) => p.text).join(" "),
    transcriptRaw: ev?.transcript ?? null,
    transcriptNorm: ev?.transcript ? ev.transcript.toLowerCase().trim() : null,
    detectedLanguage: ev?.language ?? null,
    sttConfidence: ev?.confidence ?? null,
    matchScore: match ? match.score : null,
    matchedAnswer: match?.matchedAnswer ?? null,
    matchedLanguage: match?.matchedLanguage ?? null,
    verdict: match ? match.verdict : "silence",
    judgedBy: match ? (ev?.match?.judgedBy ?? "rules") : "none",
    intent: null,
    audioPath: ev?.audioPath ?? null,
    responseLatencyMs: ev?.latencyMs ?? null,
    reason: match?.reason ?? null,
    ...extra,
  };
}

function hint(r: Run, item: CatalogItem, level: number): { text: string; lang: Lang } | null {
  const lang = r.s.ctx.lang;
  if (item.type === "repetition") {
    const phrase = pickLangEntry((item.content as RepetitionContent).phrase, lang)?.[0] ?? "";
    if (level === 1) return r.say("repetitionHint1", { phrase });
    if (level === 2) return r.say("repetitionHint2", { cue: `${phrase.split(/\s+/)[0]}…` });
    return r.say("modelPhrase", { phrase });
  }
  const c = item.content as NamingContent | CompletionContent;
  if (level === 1) {
    const cue = pickLangEntry(c.semanticCue, lang);
    return cue ? r.sayRaw(cue[0], cue[1]) : null;
  }
  if (level === 2) {
    const cue = pickLangEntry(c.phonemicCue, lang);
    return cue ? r.say("phonemicCue", { cue: cue[0] }) : null;
  }
  const answer = pickLangEntry(c.modelAnswer, lang)?.[0] ?? item.englishName;
  return r.say("model", { answer });
}

function escalate(r: Run, wasPartial: boolean) {
  const s = r.s;
  const item = s.items[s.index];
  let next = s.item.hintLevel + 1;
  if (next > s.ctx.maxHints || next > 3) {
    r.say("effortPraise");
    return finishItem(r, finalFromBest(s.item));
  }
  const parts: { text: string; lang: Lang }[] = [];
  if (wasPartial) parts.push(r.say("closeTry"));
  let h = hint(r, item, next);
  while (!h && next < 3) {
    next += 1; // cue missing in data: skip to the next level
    h = hint(r, item, next);
  }
  if (!h) {
    r.say("effortPraise");
    return finishItem(r, finalFromBest(s.item));
  }
  s.item.hintLevel = next;
  if (next === 3) s.item.modelGiven = true;
  parts.push(h);
  r.ask(...parts);
}

function handleScored(r: Run, ev: SpeechResult | null, match: MatchResult) {
  const s = r.s;
  const item = s.items[s.index];
  s.item.turns.push(makeTurn(s, ev, match));

  if (match.verdict !== "silence") s.scoredTurns += 1;
  if (match.verdict === "unclear") s.unclearTurns += 1;
  if (match.verdict === "unclear" && (ev?.confidence ?? 1) < 0.25) s.lowConfUnclearStreak += 1;
  else s.lowConfUnclearStreak = 0;

  // Red-flag rule 3: patient usually speaks clearly but suddenly cannot be understood.
  if (s.lowConfUnclearStreak >= 3 && (s.ctx.baselineAccuracy ?? 0) >= 0.5) {
    return redFlag(r, ev?.transcript ?? "", "Three very unclear responses in a row from a patient who usually speaks clearly.");
  }

  const prevBest = s.item.best;
  if (!prevBest || VERDICT_RANK[match.verdict] > VERDICT_RANK[prevBest]) {
    s.item.best = match.verdict;
    s.item.correctOnlyAtModel = match.verdict === "correct" && s.item.modelGiven;
  }

  if (item.type === "warmup") {
    r.say("warmupPraise");
    const fs: FinalScore = match.verdict === "correct" ? "correct" : match.verdict === "partial" ? "partial" : "incorrect";
    return finishItem(r, fs);
  }

  if (s.item.modelGiven) {
    r.say("effortPraise");
    return finishItem(r, finalFromBest(s.item));
  }

  switch (match.verdict) {
    case "correct":
      r.say("praise", {}, s.praiseCounter++);
      return finishItem(r, "correct");
    case "unclear":
      if (s.item.unclearCount === 0) {
        s.item.unclearCount = 1;
        return r.ask(r.say("unclearRepeat"));
      }
      r.say("unclearMoveOn");
      return finishItem(r, "needs_review");
    default:
      return escalate(r, match.verdict === "partial");
  }
}

function handleItemSpeech(r: Run, ev: SpeechResult) {
  const s = r.s;
  const item = s.items[s.index];
  const intent = ev.intent ?? detectIntent(ev.transcript).intent;
  const meta = (i: Intent) => s.item.turns.push(makeTurn(s, ev, null, { verdict: "meta", intent: i, judgedBy: "rules" }));

  switch (intent) {
    case "emergency":
      meta(intent);
      return redFlag(r, ev.transcript, `Possible emergency said during practice: "${ev.transcript}"`);
    case "stop":
      meta(intent);
      return closing(r, "patient_stop");
    case "tired":
      meta(intent);
      return enterFatigue(r, "item");
    case "medical_question":
      meta(intent);
      r.say("medicalDeflect");
      r.actions.push({
        type: "raise_flag",
        flag: { type: "medical_question", severity: "medium", message: "Medical question asked during practice.", transcript: ev.transcript },
      });
      return r.repeatAsk();
    case "repeat_request":
      meta(intent);
      return r.repeatAsk();
    case "caregiver_answering":
      if (!s.item.caregiverRetryUsed) {
        meta(intent);
        s.item.caregiverRetryUsed = true;
        r.say("caregiverRedirect", { name: s.ctx.firstName });
        if (!s.caregiverFlagged) {
          s.caregiverFlagged = true;
          r.actions.push({
            type: "raise_flag",
            flag: { type: "caregiver_answering", severity: "low", message: "Caregiver answered for the patient.", transcript: ev.transcript },
          });
        }
        return r.repeatAsk();
      }
      break; // second time: score what was said
    default:
      break;
  }

  const match =
    ev.match ??
    scoreForItem(item, ev.transcript, {
      lang: s.ctx.lang,
      knownLanguages: s.ctx.knownLanguages,
      firstName: s.ctx.firstName,
      confidence: ev.confidence,
    });
  handleScored(r, ev, match);
}

export function step(prev: EngineState, event: EngineEvent): { state: EngineState; actions: Action[] } {
  const s: EngineState = structuredClone(prev);
  if (event.now !== undefined) s.now = event.now;
  const r = new Run(s);

  if (s.phase === "ENDED" || s.phase === "RED_FLAG") return { state: s, actions: [] };

  if (event.type === "TTS_DONE") return { state: s, actions: [] };

  if (event.type === "USER_END_BUTTON") {
    saveInProgress(r);
    endSession(r, "ended_early", "patient_stop");
    return { state: s, actions: r.actions };
  }
  if (event.type === "ERROR") {
    saveInProgress(r);
    endSession(r, "ended_early", "error");
    return { state: s, actions: r.actions };
  }

  switch (s.phase) {
    case "IDLE":
      if (event.type === "START") {
        s.startedAt = s.now;
        s.phase = "CONSENT";
        r.actions.push({ type: "show_item", itemId: null, index: 0, total: s.items.length });
        r.ask(r.say("greeting", { honorific: s.ctx.honorificName }));
      }
      break;

    case "CONSENT":
      if (event.type === "SILENCE_TIMEOUT" || (event.type === "SPEECH_RESULT" && !event.transcript.trim())) {
        if (s.consentRetries === 0) {
          s.consentRetries = 1;
          r.ask(r.say("consentRetry"));
        } else {
          closing(r, "no_response");
        }
      } else if (event.type === "SPEECH_RESULT") {
        const intent = event.intent ?? detectIntent(event.transcript).intent;
        if (intent === "emergency") redFlag(r, event.transcript, `Possible emergency said at call start: "${event.transcript}"`);
        else if (intent === "stop" || yesNo(event.transcript) === "no") closing(r, "patient_stop");
        else startItem(r); // anything else counts as agreement; keeps the call moving
      }
      break;

    case "WARMUP":
    case "EXERCISE":
      if (event.type === "SILENCE_TIMEOUT") handleScored(r, null, { verdict: "silence", score: 0, reason: "no speech before timeout" });
      else if (event.type === "SPEECH_RESULT") handleItemSpeech(r, event);
      break;

    case "FATIGUE_CHECK":
      if (event.type === "SILENCE_TIMEOUT") closing(r, "patient_tired");
      else if (event.type === "SPEECH_RESULT") {
        const intent = event.intent ?? detectIntent(event.transcript).intent;
        if (intent === "emergency") {
          redFlag(r, event.transcript, `Possible emergency said during practice: "${event.transcript}"`);
          break;
        }
        const yn = yesNo(event.transcript);
        if (yn === "yes" || !event.transcript.trim()) closing(r, "patient_tired");
        else if (yn === "unknown" && (intent === "stop" || intent === "tired")) closing(r, "patient_tired");
        else {
          r.say("fatigueContinue");
          if (s.fatigueResume === "item" && s.items[s.index]) {
            s.phase = s.items[s.index].type === "warmup" ? "WARMUP" : "EXERCISE";
            r.repeatAsk();
          } else {
            startItem(r);
          }
        }
      }
      break;
  }

  return { state: s, actions: r.actions };
}
