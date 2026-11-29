import { describe, expect, it } from "vitest";
import { CATALOG } from "@/lib/items/catalog";
import { demoUtterance } from "@/lib/session/demo";
import { scoreForItem } from "@/lib/session/scoring";
import { LANGS } from "@/lib/types";

const scored = CATALOG.filter((i) => i.type === "naming" || i.type === "completion");

describe("demo controls", () => {
  it("'Say partial' is never scored correct, for every item and language", () => {
    const bad: string[] = [];
    for (const item of scored) {
      for (const lang of LANGS) {
        const u = demoUtterance("partial", item, lang, "Ramesh");
        if (u.kind !== "speech") continue;
        const v = scoreForItem(item, u.transcript, { lang, knownLanguages: [lang, "hi", "en"], firstName: "Ramesh", confidence: u.confidence }).verdict;
        if (v === "correct") bad.push(`${item.id}/${lang}: ${u.transcript}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("'Say correct (Hindi)' is correct for a Hindi speaker on every scored item", () => {
    const bad = scored.filter((item) => {
      const u = demoUtterance("correct_hi", item, "hi", "Kamala");
      return u.kind !== "speech" || scoreForItem(item, u.transcript, { lang: "hi", knownLanguages: ["hi", "en"], firstName: "Kamala" }).verdict !== "correct";
    });
    expect(bad.map((i) => i.id)).toEqual([]);
  });
});
