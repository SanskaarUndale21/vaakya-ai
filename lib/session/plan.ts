import type { CatalogItem } from "@/lib/types";

export type PlanSettings = {
  warmupEnabled: boolean;
  namingCount: number;
  repetitionCount: number;
  completionCount: number;
  difficulty: number;
  itemIds: string[];
};

/** Small deterministic PRNG so the same seed gives the same session order (testable). */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Ordered item list for one session: warm-up, naming, repetition, completion.
 * Therapist-chosen ids win; otherwise pick by difficulty, preferring the exact
 * level and topping up from easier ones so a session is never short.
 */
export function buildSessionItems(
  plan: PlanSettings,
  catalog: CatalogItem[],
  seed: number,
): CatalogItem[] {
  const rand = mulberry32(seed);
  const chosen = new Set(plan.itemIds);

  const pick = (type: CatalogItem["type"], count: number): CatalogItem[] => {
    if (count <= 0) return [];
    const ofType = catalog.filter((i) => i.type === type);
    const fromPlan = shuffle(ofType.filter((i) => chosen.has(i.id)), rand);
    if (fromPlan.length >= count) return fromPlan.slice(0, count);
    const exact = shuffle(
      ofType.filter((i) => !chosen.has(i.id) && i.difficulty === plan.difficulty),
      rand,
    );
    const easier = shuffle(
      ofType.filter((i) => !chosen.has(i.id) && i.difficulty < plan.difficulty),
      rand,
    );
    const harder = shuffle(
      ofType.filter((i) => !chosen.has(i.id) && i.difficulty > plan.difficulty),
      rand,
    );
    return [...fromPlan, ...exact, ...easier, ...harder].slice(0, count);
  };

  // Greeting first, then counting: an easy, automatic start (spec: 1-2 warm-ups).
  const warmups = plan.warmupEnabled
    ? (["greeting_reply", "count_1_5"]
        .map((id) => catalog.find((i) => i.id === id))
        .filter(Boolean) as CatalogItem[])
    : [];

  return [
    ...warmups,
    ...pick("naming", plan.namingCount),
    ...pick("repetition", plan.repetitionCount),
    ...pick("completion", plan.completionCount),
  ];
}
