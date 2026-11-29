/** Tunable thresholds for answer matching. Kept in one place so therapists' feedback can tune them. */
export const MATCH_CONFIG = {
  correctThreshold: 0.8,
  partialThreshold: 0.55,
  relatedThreshold: 0.8,
  /** Below this STT confidence a non-correct verdict becomes "unclear". */
  lowConfidence: 0.5,
  /** Meaningful tokens needed before an undecided answer is sent to the LLM judge. */
  judgeMinTokens: 3,
  repetitionWordThreshold: 0.75,
  repetitionCorrect: 0.75,
  repetitionPartial: 0.4,
  warmupWordThreshold: 0.75,
  nameThreshold: 0.75,
  maxWindow: 3,
} as const;
