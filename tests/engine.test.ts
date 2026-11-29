import { describe, expect, it } from "vitest";
import { getCatalogItem } from "@/lib/items/catalog";
import {
  createEngine,
  step,
  type Action,
  type EngineContext,
  type EngineEvent,
  type EngineState,
} from "@/lib/session/engine";
import type { CatalogItem } from "@/lib/types";

const ctx: EngineContext = {
  lang: "hi",
  knownLanguages: ["hi", "en"],
  honorificName: "Kamala ji",
  firstName: "Kamala",
  callTime: "11:30",
  hintDelaySec: 10,
  maxHints: 3,
  sessionMaxMinutes: 12,
  previousCorrect: 1,
  baselineAccuracy: 0.6,
};

const items = (...ids: string[]): CatalogItem[] => ids.map(getCatalogItem);

/** Drive the engine with a list of events, collecting every action. */
function run(state: EngineState, events: EngineEvent[]) {
  let s = state;
  const all: Action[] = [];
  for (const e of events) {
    const out = step(s, e);
    s = out.state;
    all.push(...out.actions);
  }
  return { state: s, actions: all };
}

const say = (transcript: string, confidence = 0.9): EngineEvent => ({ type: "SPEECH_RESULT", transcript, confidence });
const silence: EngineEvent = { type: "SILENCE_TIMEOUT" };
const spoken = (a: Action[]) => a.filter((x) => x.type === "speak").map((x) => (x as { text: string }).text);
const saved = (a: Action[]) =>
  a.flatMap((x) => (x.type === "save_attempt" ? [x.attempt] : []));
const ended = (a: Action[]) => a.find((x) => x.type === "end_session") as Extract<Action, { type: "end_session" }> | undefined;
const begin = (its: CatalogItem[], c = ctx) => run(createEngine(c, its), [{ type: "START" }, say("haan")]);

describe("session engine", () => {
  it("greets, asks consent and starts the first item", () => {
    const { state, actions } = begin(items("tawa"));
    expect(spoken(actions)[0]).toContain("Namaste Kamala ji");
    expect(state.phase).toBe("EXERCISE");
    expect(actions.at(-1)?.type).toBe("listen");
  });

  it("happy path: all correct, no hints, session completed", () => {
    const s0 = begin(items("tawa", "spoon", "comb")).state;
    const { state, actions } = run(s0, [say("tawa"), say("chammach"), say("kangha")]);
    const attempts = saved(actions);
    expect(attempts.map((a) => a.finalScore)).toEqual(["correct", "correct", "correct"]);
    expect(attempts.every((a) => a.hintLevelReached === 0)).toBe(true);
    expect(ended(actions)?.status).toBe("completed");
    expect(ended(actions)?.correctCount).toBe(3);
    expect(spoken(actions).at(-1)).toContain("Kal se behtar");
    expect(state.phase).toBe("ENDED");
  });

  it("partial -> hint 1 -> correct gives correct with hintLevelReached 1", () => {
    const s0 = begin(items("tawa")).state;
    const { actions } = run(s0, [say("tama"), say("tawa")]);
    const texts = spoken(actions);
    expect(texts[0]).toContain("Kareeb hai");
    expect(texts[1]).toContain("chapta aur garam");
    const [a] = saved(actions);
    expect(a.finalScore).toBe("correct");
    expect(a.hintLevelReached).toBe(1);
  });

  it("partial walks hint 1, hint 2, then the model, in order", () => {
    const s0 = begin(items("tawa")).state;
    const { actions } = run(s0, [say("ta…"), say("ta…"), say("ta…")]);
    const texts = spoken(actions);
    expect(texts.some((t) => t.includes("chapta aur garam"))).toBe(true);
    expect(texts.some((t) => t.includes("ta… se shuru"))).toBe(true);
    expect(texts.some((t) => t.includes("Yeh tawa hai. Mere saath boliye"))).toBe(true);
    const order = ["chapta", "se shuru", "Mere saath"].map((k) => texts.findIndex((t) => t.includes(k)));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("silence x3 -> model -> repetition fails -> incorrect, next item", () => {
    const s0 = begin(items("tawa", "spoon")).state;
    const { state, actions } = run(s0, [silence, silence, silence, say("kursi")]);
    const [a] = saved(actions);
    expect(a.finalScore).toBe("incorrect");
    expect(a.hintLevelReached).toBe(3);
    expect(state.index).toBe(1);
    expect(state.phase).toBe("EXERCISE");
  });

  it("correct only after the model counts as partial", () => {
    const s0 = begin(items("tawa")).state;
    const { actions } = run(s0, [silence, silence, silence, say("tawa")]);
    expect(saved(actions)[0].finalScore).toBe("partial");
  });

  it("unclear twice -> needs_review", () => {
    const s0 = begin(items("tawa", "spoon")).state;
    const { actions } = run(s0, [say("…", 0.2), say("…", 0.2)]);
    const texts = spoken(actions);
    expect(texts[0]).toContain("theek se sunai nahi diya");
    expect(saved(actions)[0].finalScore).toBe("needs_review");
  });

  it("emergency phrase mid-item -> red flag, session ends", () => {
    const s0 = begin(items("tawa", "spoon")).state;
    const { state, actions } = run(s0, [say("Papa gir gaye hain")]);
    expect(actions.some((a) => a.type === "show_red_flag")).toBe(true);
    const flag = actions.find((a) => a.type === "raise_flag");
    expect(flag && flag.type === "raise_flag" && flag.flag.severity).toBe("high");
    expect(ended(actions)?.status).toBe("red_flag");
    expect(spoken(actions).some((t) => t.includes("108"))).toBe(true);
    expect(state.phase).toBe("ENDED");
  });

  it("red flag in Kannada is repeated in Hindi", () => {
    const s0 = begin(items("tawa"), { ...ctx, lang: "kn", knownLanguages: ["kn", "hi"] }).state;
    const { actions } = run(s0, [say("Papa gir gaye hain")]);
    const texts = spoken(actions);
    expect(texts.some((t) => t.startsWith("Iga abhyasa"))).toBe(true);
    expect(texts.some((t) => t.startsWith("Abhi practice band"))).toBe(true);
  });

  it("medical question -> deflection, flag, same item continues", () => {
    const s0 = begin(items("tawa", "spoon")).state;
    const { state, actions } = run(s0, [say("BP ki goli leni hai kya?")]);
    expect(spoken(actions)[0]).toContain("doctor se poochiye");
    const flag = actions.find((a) => a.type === "raise_flag");
    expect(flag && flag.type === "raise_flag" && flag.flag.type).toBe("medical_question");
    expect(state.index).toBe(0);
    expect(state.item.hintLevel).toBe(0);
    expect(actions.at(-1)?.type).toBe("listen");
    const next = run(state, [say("tawa")]);
    expect(saved(next.actions)[0].finalScore).toBe("correct");
  });

  it("two silent items in a row -> fatigue check", () => {
    const s0 = begin(items("tawa", "spoon", "comb")).state;
    const quiet = [silence, silence, silence, silence];
    const { state, actions } = run(s0, [...quiet, ...quiet]);
    expect(state.phase).toBe("FATIGUE_CHECK");
    expect(spoken(actions).at(-1)).toContain("thak gaye");
  });

  it("'I'm tired' asks the fatigue question; yes ends politely", () => {
    const s0 = begin(items("tawa", "spoon")).state;
    const a = run(s0, [say("thak gaya")]);
    expect(a.state.phase).toBe("FATIGUE_CHECK");
    const b = run(a.state, [say("haan")]);
    expect(ended(b.actions)?.endReason).toBe("patient_tired");
    expect(ended(b.actions)?.status).toBe("ended_early");
    expect(spoken(b.actions).at(-1)).toContain("Kal 11:30 baje");
  });

  it("fatigue 'no' continues the same item", () => {
    const s0 = begin(items("tawa", "spoon")).state;
    const { state, actions } = run(s0, [say("thak gaya"), say("nahi")]);
    expect(state.phase).toBe("EXERCISE");
    expect(state.index).toBe(0);
    expect(spoken(actions).at(-1)).toContain("Yeh kya hai?");
  });

  it("no answer at consent twice -> missed", () => {
    const { actions } = run(createEngine(ctx, items("tawa")), [{ type: "START" }, silence, silence]);
    expect(spoken(actions)[1]).toContain("sun pa rahe");
    expect(ended(actions)?.status).toBe("missed");
    expect(ended(actions)?.endReason).toBe("no_response");
  });

  it("no at consent -> patient_stop", () => {
    const { actions } = run(createEngine(ctx, items("tawa")), [{ type: "START" }, say("nahi")]);
    expect(ended(actions)?.endReason).toBe("patient_stop");
  });

  it("caregiver answering -> redirect once, low flag, retry same level", () => {
    const s0 = begin(items("tawa")).state;
    const { state, actions } = run(s0, [say("papa keh rahe hain tawa")]);
    expect(spoken(actions)[0]).toContain("Kamala ko khud bolne dijiye");
    const flag = actions.find((a) => a.type === "raise_flag");
    expect(flag && flag.type === "raise_flag" && flag.flag.severity).toBe("low");
    expect(state.item.hintLevel).toBe(0);
  });

  it("repeat request repeats the prompt without a hint", () => {
    const s0 = begin(items("tawa")).state;
    const { state, actions } = run(s0, [say("phir se")]);
    expect(spoken(actions)[0]).toContain("Yeh kya hai?");
    expect(state.item.hintLevel).toBe(0);
  });

  it("stop mid-session closes with patient_stop", () => {
    const s0 = begin(items("tawa", "spoon")).state;
    const { actions } = run(s0, [say("bas")]);
    expect(ended(actions)?.endReason).toBe("patient_stop");
  });

  it("warm-up always praises and moves on", () => {
    const s0 = begin(items("count_1_5", "tawa")).state;
    expect(s0.phase).toBe("WARMUP");
    const { state, actions } = run(s0, [say("ek do")]);
    expect(spoken(actions)[0]).toContain("Achha");
    expect(state.phase).toBe("EXERCISE");
  });

  it("repetition item uses the phrase and word-overlap scoring", () => {
    const s0 = begin(items("rep_chai_garam")).state;
    const { actions } = run(s0, [say("chai garam hai")]);
    expect(saved(actions)[0].finalScore).toBe("correct");
  });

  it("three very unclear turns from a usually-clear patient -> red flag", () => {
    const s0 = begin(items("tawa", "spoon", "comb")).state;
    const { actions } = run(s0, [say("…", 0.1), say("…", 0.1), say("…", 0.1)]);
    expect(ended(actions)?.status).toBe("red_flag");
  });

  it("end button saves the half-done item as skipped", () => {
    const s0 = begin(items("tawa", "spoon")).state;
    const { actions } = run(s0, [silence, { type: "USER_END_BUTTON" }]);
    expect(saved(actions)[0].finalScore).toBe("skipped");
    expect(ended(actions)?.endReason).toBe("patient_stop");
  });

  it("is deterministic and does not mutate the input state", () => {
    const s0 = begin(items("tawa")).state;
    const snapshot = JSON.stringify(s0);
    const a = step(s0, say("tama"));
    const b = step(s0, say("tama"));
    expect(JSON.stringify(s0)).toBe(snapshot);
    expect(a.actions).toEqual(b.actions);
  });
});
