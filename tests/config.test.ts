import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const KEYS = [
  "VAAKYA_MODE", "STT_PROVIDER", "TTS_PROVIDER", "LLM_PROVIDER",
  "SARVAM_API_KEY", "OPENAI_API_KEY", "ELEVENLABS_API_KEY", "ANTHROPIC_API_KEY", "LLM_MODEL",
];
let saved: Record<string, string | undefined> = {};

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k];
});
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

const load = async () => (await import("@/lib/adapters/config")).providerConfig();

describe("providerConfig auto-detect", () => {
  it("no keys: demo mode, everything falls back, says so", async () => {
    const c = await load();
    expect([c.mode, c.stt, c.tts, c.llm]).toEqual(["mock", "mock", "browser", "mock"]);
    expect(c.notices[0]).toMatch(/No API keys set/);
    expect(c.services.every((s) => !s.live)).toBe(true);
  });

  it("empty strings count as not set", async () => {
    process.env.SARVAM_API_KEY = "  ";
    process.env.STT_PROVIDER = "";
    const c = await load();
    expect(c.stt).toBe("mock");
  });

  it("Sarvam key alone turns on live STT and voice", async () => {
    process.env.SARVAM_API_KEY = "x";
    const c = await load();
    expect([c.mode, c.stt, c.tts, c.llm]).toEqual(["live", "sarvam", "sarvam", "mock"]);
  });

  it("OpenAI + ElevenLabs keys pick whisper and elevenlabs", async () => {
    process.env.OPENAI_API_KEY = "x";
    process.env.ELEVENLABS_API_KEY = "x";
    const c = await load();
    expect([c.stt, c.tts]).toEqual(["whisper", "elevenlabs"]);
  });

  it("judge needs key and model", async () => {
    process.env.ANTHROPIC_API_KEY = "x";
    let c = await load();
    expect(c.llm).toBe("mock");
    expect(c.notices.join(" ")).toMatch(/LLM_MODEL not set/);
    process.env.LLM_MODEL = "m";
    c = await load();
    expect(c.llm).toBe("anthropic");
  });

  it("explicit provider without key falls back with a notice", async () => {
    process.env.STT_PROVIDER = "whisper";
    const c = await load();
    expect(c.stt).toBe("mock");
    expect(c.notices[0]).toMatch(/OPENAI_API_KEY not set/);
  });

  it("VAAKYA_MODE=mock forces demo buttons even with keys", async () => {
    process.env.SARVAM_API_KEY = "x";
    process.env.VAAKYA_MODE = "mock";
    const c = await load();
    expect([c.mode, c.stt, c.tts]).toEqual(["mock", "mock", "sarvam"]);
  });
});
