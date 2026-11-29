import type { Lang } from "@/lib/types";
import { en, type Script, type ScriptKey } from "./en";
import { hi } from "./hi";
import { kn } from "./kn";
import { mr } from "./mr";

export const SCRIPTS: Record<Lang, Script> = { en, hi, kn, mr };
export type { ScriptKey };

/** Resolve a line in `lang`, falling back to Hindi then English. Returns the language actually used. */
export function line(
  lang: Lang,
  key: ScriptKey,
  vars: Record<string, string | number> = {},
  variant = 0,
): { text: string; lang: Lang } {
  const order: Lang[] = [lang, "hi", "en"];
  for (const l of order) {
    const v = SCRIPTS[l][key];
    if (v === undefined) continue;
    const raw = typeof v === "string" ? v : v[variant % v.length];
    return { text: fill(raw, vars), lang: l };
  }
  throw new Error(`Missing script key ${key}`);
}

export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

/** Words the coach must never say (spec 9.4). Used by tests. */
export const FORBIDDEN_WORDS = ["wrong", "galat", "tappu", "chuk", "incorrect"];
