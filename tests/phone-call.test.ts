import { describe, expect, it } from "vitest";
import { CATALOG } from "@/lib/items/catalog";
import { correctAnswer } from "@/lib/session/demo";
import { agentVariables, analyzeCall, toE164India } from "@/lib/session/phone-call";
import type { CatalogItem } from "@/lib/types";

const naming = CATALOG.filter((i) => i.type === "naming").slice(0, 3) as CatalogItem[];
const warm = CATALOG.find((i) => i.type === "warmup") as CatalogItem;
const ctx = { lang: "kn" as const, knownLanguages: ["kn", "hi"] as ("kn" | "hi")[], firstName: "Ramesh" };

describe("toE164India", () => {
  it.each([
    ["9876543210", "+919876543210"],
    ["098765 43210", "+919876543210"],
    ["+91 98765-43210", "+919876543210"],
    ["919876543210", "+919876543210"],
    ["+1 415 555 0100", "+14155550100"],
  ])("%s -> %s", (raw, out) => expect(toE164India(raw)).toBe(out));
  it("rejects junk", () => {
    expect(toE164India("12345")).toBeNull();
    expect(toE164India(null)).toBeNull();
  });
});

describe("agentVariables", () => {
  it("lists exercise items with accepted answers in each known language, skips warmups", () => {
    const v = agentVariables({ honorificName: "Ramesh avare", caregiverName: "Sunita", lang: "kn", known: ["kn", "hi"], items: [warm, ...naming], maxMinutes: 12 });
    expect(v.patient_name).toBe("Ramesh avare");
    expect(v.language).toBe("Kannada");
    expect(v.item_count).toBe("3");
    expect(v.items.split("\n")).toHaveLength(3);
    expect(v.items).toContain("Kannada:");
    expect(v.items).toContain("Hindi:");
    expect(v.items).toContain(naming[0].englishName);
  });
});

describe("analyzeCall", () => {
  it("scores items from patient lines, skips unanswered ones, flags medical and emergency", () => {
    const lines = [
      { role: "agent" as const, text: "Namaskara Ramesh avare" },
      { role: "user" as const, text: correctAnswer(naming[0], "hi", "Ramesh") },
      { role: "user" as const, text: "BP ki goli leni hai kya?" },
      { role: "user" as const, text: "Papa gir gaye hain" },
    ];
    const { attempts, flags } = analyzeCall(lines, [warm, ...naming], ctx);
    expect(attempts).toHaveLength(3);
    expect(attempts[0].finalScore).toBe("correct");
    expect(attempts[1].finalScore).toBe("skipped");
    expect(flags.map((f) => f.type).sort()).toEqual(["medical_question", "red_flag"]);
  });

  it("empty transcript: everything skipped, no flags", () => {
    const { attempts, flags } = analyzeCall([], naming, ctx);
    expect(attempts.every((a) => a.finalScore === "skipped")).toBe(true);
    expect(flags).toEqual([]);
  });
});
