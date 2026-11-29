/**
 * Every line the coach speaks lives here. Rules (spec 9.4): never say "wrong",
 * one idea per sentence, most sentences under 10 words.
 * Placeholders: {name}, {honorific}, {cue}, {answer}, {phrase}, {stem}, {count}, {comparison}, {time}.
 */
export const en = {
  greeting: "Namaste {honorific}! I am Vaakya. Shall we practise for ten minutes?",
  consentRetry: "Can you hear me?",
  noResponseGoodbye: "I could not hear you. I will call again later.",
  praise: ["Very good!", "Excellent!", "Well done!", "That's right!"],
  warmupPraise: "Good. Let's begin.",
  closeTry: "Close! Let's try together.",
  repetitionPrompt: "Say after me. {phrase}",
  repetitionHint1: "Listen again. {phrase}",
  repetitionHint2: "It starts with {cue}",
  completionPrompt: "Finish the sentence. {stem}",
  phonemicCue: "It starts with {cue}",
  model: "It's {answer}. Say it with me. {answer}.",
  modelPhrase: "Say it with me. {phrase}",
  effortPraise: "Good effort! Let's do the next one.",
  unclearRepeat: "Sorry, I didn't hear clearly. Can you say it once more?",
  unclearMoveOn: "No problem. Let's try the next one.",
  medicalDeflect: "That is a question for your doctor. I have noted it for your therapist.",
  caregiverRedirect: "Thank you. Let {name} try on their own, please.",
  redFlag: "Please stop the practice now. If {name} is not well, please call 108 immediately.",
  fatigueAsk: "Are you tired? Shall we stop for today?",
  fatigueContinue: "Okay. Let's continue.",
  closing: "Today you named {count} things. {comparison} See you tomorrow at {time}!",
  comparisonBetter: "Better than last time!",
  comparisonEffort: "You worked very hard!",
  goodbye: "Thank you. Rest well.",
} as const;

export type ScriptKey = keyof typeof en;
export type ScriptValue = string | readonly string[];
export type Script = { [K in ScriptKey]?: ScriptValue };
