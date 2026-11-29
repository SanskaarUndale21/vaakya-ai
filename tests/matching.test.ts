import { describe, expect, it } from "vitest";
import { CATALOG, getCatalogItem } from "@/lib/items/catalog";
import { normalize, normalizeAnswer } from "@/lib/matching/normalize";
import { scoreAnswer, scoreRepetition, scoreWarmup } from "@/lib/matching/score";
import { transliterate } from "@/lib/matching/transliterate";
import type { CompletionContent, Lang, NamingContent, WarmupContent } from "@/lib/types";

const naming = (id: string) => getCatalogItem(id).content as NamingContent;
const RAMESH: Lang[] = ["kn", "hi", "mr"];
const KAMALA: Lang[] = ["hi", "en"];

describe("transliteration", () => {
  it.each([
    ["तवा", "tavaa"],
    ["ಕಾವಲಿ", "kaavali"],
    ["ಬಾಚಣಿಗೆ", "baachanige"],
    ["कुर्सी", "kursee"],
    ["घड़ी", "ghadee"],
    ["आंबा", "aambaa"],
    ["ಬಾಳೆಹಣ್ಣು", "baalehannu"],
  ])("%s -> %s", (input, out) => {
    expect(transliterate(input)).toBe(out);
  });

  it("every native-script seed answer matches its romanized sibling", () => {
    const misses: string[] = [];
    for (const item of CATALOG) {
      if (item.type !== "naming" && item.type !== "completion") continue;
      const c = item.content as NamingContent | CompletionContent;
      for (const [lang, list] of Object.entries(c.accepted)) {
        const roman = (list ?? []).filter((a) => /^[a-z -]+$/i.test(a));
        const native = (list ?? []).filter((a) => !/^[a-z -]+$/i.test(a));
        for (const n of native) {
          const r = scoreAnswer(n, c, [lang as Lang]);
          if (r.verdict !== "correct") misses.push(`${item.id}/${lang}: ${n} -> ${normalizeAnswer(n)} vs ${roman.map(normalizeAnswer)}`);
        }
      }
    }
    expect(misses).toEqual([]);
  });
});

describe("normalize", () => {
  it("drops fillers and folds aspiration", () => {
    expect(normalize("umm thava hmm")).toEqual(["tav"]);
  });
  it("collapses doubled letters and trailing schwa", () => {
    expect(normalize("chappal")).toEqual(normalize("chapal"));
    expect(normalize("baagilu")).toEqual(["bagil"]);
  });
});

describe("scoreAnswer (naming)", () => {
  it.each(["tawa", "tava", "thava", "तवा"])("%s is correct for tawa", (t) => {
    expect(scoreAnswer(t, naming("tawa"), KAMALA).verdict).toBe("correct");
  });

  it("kaavali is correct for a Kannada speaker", () => {
    const r = scoreAnswer("kaavali", naming("tawa"), RAMESH);
    expect(r.verdict).toBe("correct");
    expect(r.matchedLanguage).toBe("kn");
  });

  it("kaavali from a hi/en patient is correct but flagged as unlisted language", () => {
    const r = scoreAnswer("kaavali", naming("tawa"), KAMALA);
    expect(r.verdict).toBe("correct");
    expect(r.reason).toContain("answered in unlisted language");
  });

  it("tama is a partial near-miss", () => {
    expect(scoreAnswer("tama", naming("tawa"), KAMALA).verdict).toBe("partial");
  });

  it("ta… ta… is partial (first syllable)", () => {
    expect(scoreAnswer("ta… ta…", naming("tawa"), KAMALA).verdict).toBe("partial");
  });

  it("roti wala is partial (related word)", () => {
    const r = scoreAnswer("roti wala", naming("tawa"), KAMALA);
    expect(r.verdict).toBe("partial");
    expect(r.reason).toContain("related");
  });

  it.each(["umm hmm", "", "   "])("%j is silence", (t) => {
    expect(scoreAnswer(t, naming("tawa"), KAMALA).verdict).toBe("silence");
  });

  it.each(["auto rickshaw", "rickshaw", "auto"])("%s is correct for auto", (t) => {
    expect(scoreAnswer(t, naming("auto"), RAMESH).verdict).toBe("correct");
  });

  it("ಬಾಚಣಿಗೆ is correct for comb", () => {
    expect(scoreAnswer("ಬಾಚಣಿಗೆ", naming("comb"), RAMESH).verdict).toBe("correct");
  });

  it("split syllables 'ta wa' still match", () => {
    expect(scoreAnswer("ta wa", naming("tawa"), KAMALA).verdict).toBe("correct");
  });

  it("low confidence with a wrong answer is unclear", () => {
    expect(scoreAnswer("kursi", naming("tawa"), KAMALA, { confidence: 0.3 }).verdict).toBe("unclear");
  });

  it("low confidence does not demote a correct answer", () => {
    expect(scoreAnswer("tawa", naming("tawa"), KAMALA, { confidence: 0.3 }).verdict).toBe("correct");
  });

  it("noise transcript with low confidence is unclear, not silence", () => {
    expect(scoreAnswer("…", naming("tawa"), KAMALA, { confidence: 0.2 }).verdict).toBe("unclear");
  });

  it("an unrelated long description asks for the judge", () => {
    const r = scoreAnswer("woh garam wali cheez", naming("tawa"), KAMALA);
    expect(r.verdict).toBe("incorrect");
    expect(r.needsJudge).toBe(true);
  });

  it("answer inside a sentence is found", () => {
    expect(scoreAnswer("yeh to chammach hai", naming("spoon"), KAMALA).verdict).toBe("correct");
  });

  it("a different object is not correct", () => {
    expect(scoreAnswer("kursi", naming("tawa"), KAMALA).verdict).not.toBe("correct");
  });
});

describe("scoreAnswer (completion)", () => {
  const roti = getCatalogItem("comp_roti").content as CompletionContent;
  it.each(["aate se", "tawe par"])("%s completes the roti stem", (t) => {
    expect(scoreAnswer(t, roti, KAMALA).verdict).toBe("correct");
  });
});

describe("scoreRepetition", () => {
  it("chai garam for 'Chai garam hai' is partial (2/3)", () => {
    const r = scoreRepetition("chai garam", "Chai garam hai");
    expect(r.verdict).toBe("partial");
    expect(r.score).toBeCloseTo(2 / 3, 2);
  });
  it("full phrase is correct", () => {
    expect(scoreRepetition("chai garam hai", "Chai garam hai").verdict).toBe("correct");
  });
  it("unrelated is incorrect", () => {
    expect(scoreRepetition("paani", "Chai garam hai").verdict).toBe("incorrect");
  });
});

describe("scoreWarmup", () => {
  const count = getCatalogItem("count_1_5").content as WarmupContent;
  it("counts in Kannada", () => {
    expect(scoreWarmup("ondu eradu mooru naalku aidu", count, "Ramesh").verdict).toBe("correct");
  });
  it("partial count", () => {
    const r = scoreWarmup("ek do teen", count, "Ramesh");
    expect(r.verdict).toBe("partial");
    expect(r.score).toBeCloseTo(0.6);
  });
  it("greeting reply", () => {
    const g = getCatalogItem("greeting_reply").content as WarmupContent;
    expect(scoreWarmup("namaskara", g, "Ramesh").verdict).toBe("correct");
  });
  it("own name fuzzy match", () => {
    const n = getCatalogItem("name_self").content as WarmupContent;
    expect(scoreWarmup("mera naam ramesh", n, "Ramesh").verdict).toBe("correct");
  });
});
