import { describe, expect, it } from "vitest";
import { FORBIDDEN_WORDS, line, SCRIPTS } from "@/lib/scripts";
import { en } from "@/lib/scripts/en";
import { LANGS } from "@/lib/types";

const keys = Object.keys(en) as (keyof typeof en)[];

describe("spoken scripts", () => {
  it("every key exists in English and Hindi", () => {
    for (const k of keys) {
      expect(SCRIPTS.en[k], `en.${k}`).toBeDefined();
      expect(SCRIPTS.hi[k], `hi.${k}`).toBeDefined();
    }
  });

  it("other languages only use known keys", () => {
    for (const lang of LANGS) {
      for (const k of Object.keys(SCRIPTS[lang])) expect(keys).toContain(k);
    }
  });

  it("missing Kannada keys fall back to Hindi", () => {
    expect(line("kn", "effortPraise").lang).toBe("hi");
    expect(line("kn", "greeting", { honorific: "Ramesh avare" }).text).toContain("Naanu Vaakya");
  });

  it("never uses discouraging words", () => {
    for (const lang of LANGS) {
      for (const v of Object.values(SCRIPTS[lang])) {
        const texts = typeof v === "string" ? [v] : [...(v ?? [])];
        for (const t of texts) {
          for (const w of FORBIDDEN_WORDS) expect(t.toLowerCase(), `${lang}: ${t}`).not.toMatch(new RegExp(`\\b${w}\\b`));
        }
      }
    }
  });
});
