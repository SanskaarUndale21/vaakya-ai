/** Pure aggregation helpers shared by dashboard, charts, reports and the session engine baseline. */

export type AttemptLike = {
  exerciseType: string;
  finalScore: string;
  therapistScore?: string | null;
  hintLevelReached: number;
  itemId: string;
};
export type SessionLike = {
  startedAt: Date;
  status: string;
  activeSeconds: number;
  attempts: AttemptLike[];
};

/** Therapist override wins everywhere once set (spec 11.5). */
export const effectiveScore = (a: AttemptLike) => a.therapistScore ?? a.finalScore;

const counted = (a: AttemptLike) => a.exerciseType !== "warmup" && effectiveScore(a) !== "skipped";

export function accuracy(attempts: AttemptLike[]): number | null {
  const scored = attempts.filter(counted);
  if (!scored.length) return null;
  return scored.filter((a) => effectiveScore(a) === "correct").length / scored.length;
}

export function correctCount(attempts: AttemptLike[]): number {
  return attempts.filter((a) => counted(a) && effectiveScore(a) === "correct").length;
}

/** Average accuracy of the last `n` completed sessions (newest first input not required). */
export function baselineAccuracy(sessions: SessionLike[], n = 3): number | null {
  const done = sessions
    .filter((s) => s.status === "completed")
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
    .slice(0, n)
    .map((s) => accuracy(s.attempts))
    .filter((x): x is number => x !== null);
  if (!done.length) return null;
  return done.reduce((a, b) => a + b, 0) / done.length;
}

export const dayKey = (d: Date) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

export type DailyPoint = {
  day: string;
  accuracy: number | null;
  naming: number | null;
  repetition: number | null;
  completion: number | null;
  minutes: number;
};

export function dailySeries(sessions: SessionLike[], days: number, end = new Date()): DailyPoint[] {
  const out: DailyPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end);
    d.setDate(d.getDate() - i);
    const key = dayKey(d);
    const todays = sessions.filter((s) => dayKey(s.startedAt) === key);
    const attempts = todays.flatMap((s) => s.attempts);
    const byType = (t: string) => accuracy(attempts.filter((a) => a.exerciseType === t));
    out.push({
      day: key,
      accuracy: accuracy(attempts),
      naming: byType("naming"),
      repetition: byType("repetition"),
      completion: byType("completion"),
      minutes: Math.round(todays.reduce((s, x) => s + x.activeSeconds, 0) / 60),
    });
  }
  return out;
}

export function hintDistribution(attempts: AttemptLike[]) {
  const scored = attempts.filter(counted);
  const bucket = [0, 0, 0, 0];
  for (const a of scored) bucket[Math.min(3, Math.max(0, a.hintLevelReached))]++;
  return { noHint: bucket[0], hint1: bucket[1], hint2: bucket[2], modelled: bucket[3] };
}

/** Consecutive days (ending today or yesterday) with a completed or partly completed session. */
export function currentStreak(sessions: SessionLike[], today = new Date()): number {
  const practised = new Set(
    sessions.filter((s) => s.status === "completed" || s.status === "ended_early").map((s) => dayKey(s.startedAt)),
  );
  let streak = 0;
  const d = new Date(today);
  if (!practised.has(dayKey(d))) d.setDate(d.getDate() - 1);
  while (practised.has(dayKey(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export function hardestItems(attempts: AttemptLike[], top = 5) {
  const map = new Map<string, { tries: number; correct: number; hints: number }>();
  for (const a of attempts.filter(counted)) {
    const m = map.get(a.itemId) ?? { tries: 0, correct: 0, hints: 0 };
    m.tries++;
    if (effectiveScore(a) === "correct") m.correct++;
    m.hints += a.hintLevelReached;
    map.set(a.itemId, m);
  }
  return [...map.entries()]
    .map(([itemId, m]) => ({ itemId, ...m, accuracy: m.correct / m.tries }))
    .sort((a, b) => a.accuracy - b.accuracy || b.hints - a.hints)
    .slice(0, top);
}
