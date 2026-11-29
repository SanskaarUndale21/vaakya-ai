import { describe, expect, it } from "vitest";
import { detectIntent, yesNo } from "@/lib/intents";

describe("detectIntent", () => {
  it.each([
    ["stop", "stop"],
    ["bas", "stop"],
    ["band karo", "stop"],
    ["saaku", "stop"],
    ["thak gaya", "tired"],
    ["sustaagide", "tired"],
    ["phir se", "repeat_request"],
    ["kya?", "repeat_request"],
    ["innomme", "repeat_request"],
    ["BP ki goli leni hai kya?", "medical_question"],
    ["Should he take his BP tablet?", "medical_question"],
    ["Papa gir gaye hain", "emergency"],
    ["seene mein dard ho raha hai", "emergency"],
    ["chakkar aa raha hai", "emergency"],
    ["papa keh rahe hain tawa", "caregiver_answering"],
    ["he is saying tawa", "caregiver_answering"],
    ["tawa", "answer"],
  ])("%s -> %s", (text, intent) => {
    expect(detectIntent(text).intent).toBe(intent);
  });

  it("'sugar' alone is an answer, not a medical question", () => {
    expect(detectIntent("sugar").intent).toBe("answer");
    expect(detectIntent("cheeni sugar").intent).toBe("answer");
  });

  it("'sugar level' is medical", () => {
    expect(detectIntent("sugar level check karna hai").intent).toBe("medical_question");
  });

  it("emergency beats everything else", () => {
    expect(detectIntent("bas, papa gir gaye").intent).toBe("emergency");
  });

  it("long unmatched utterances ask for the LLM classifier", () => {
    expect(detectIntent("woh jo hum roz subah use karte hain rasoi mein").needsLLM).toBe(true);
  });
});

describe("yesNo", () => {
  it.each([
    ["haan", "yes"],
    ["howdu", "yes"],
    ["ho", "yes"],
    ["yes", "yes"],
    ["bas", "yes"],
    ["nahi", "no"],
    ["illa", "no"],
    ["nako", "no"],
    ["no", "no"],
    ["tawa", "unknown"],
  ])("%s -> %s", (t, v) => {
    expect(yesNo(t)).toBe(v);
  });
});
