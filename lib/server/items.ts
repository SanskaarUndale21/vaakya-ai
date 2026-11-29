import "server-only";
import type { Item } from "@/lib/generated/prisma/client";
import type { CatalogItem, ExerciseType, ItemContent } from "@/lib/types";

export function toCatalogItem(row: Item): CatalogItem {
  return {
    id: row.id,
    type: row.type as ExerciseType,
    category: row.category,
    difficulty: row.difficulty,
    englishName: row.englishName,
    imageEmoji: row.imageEmoji ?? undefined,
    content: JSON.parse(row.content) as ItemContent,
    needsNativeReview: row.needsNativeReview,
  };
}

export function parseIds(json: string | null | undefined): string[] {
  try {
    const v: unknown = JSON.parse(json ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
