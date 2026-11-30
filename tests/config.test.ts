import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const KEYS = [
  "VAAKYA_MODE", "STT_PROVIDER", "TTS_PROVIDER", "LLM_PROVIDER", "SARVAM_API_KEY", "WISPR_API_KEY",
  "SARVAM_AGENT_API_KEY", "SARVAM_ORG_ID", "SARVAM_WORKSPACE_ID", "SARVAM_AGENT_APP_ID", "SARVAM_AGENT_APP_VERSION",
  "SARVAM_CONNECTION_ID", "SARVAM_AGENT_PHONE_NUMBER", "SUPABASE_DB_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY",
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

const mod = () => import("@/lib/adapters/config");
const load = async () => (await mod()).providerConfig();

describe("providerConfig auto-detect", () => {
  it("no keys: demo mode, everything local, says so", async () => {
    const c = await load();
    expect([c.mode, c.stt, c.tts, c.llm]).toEqual(["mock", "mock", "browser", "mock"]);
    expect(c.notices[0]).toMatch(/No API keys set/);
    expect(c.services.every((s) => !s.live)).toBe(true);
    expect(c.services.find((s) => s.service === "Database")?.provider).toBe("sqlite");
    expect(c.services.find((s) => s.service === "Recordings")?.provider).toBe("disk");
  });

  it("empty strings count as not set", async () => {
    process.env.SARVAM_API_KEY = "  ";
    process.env.STT_PROVIDER = "";
    expect((await load()).stt).toBe("mock");
  });

  it("one Sarvam key turns on STT, voice and the judge", async () => {
    process.env.SARVAM_API_KEY = "x";
    const c = await load();
    expect([c.mode, c.stt, c.tts, c.llm]).toEqual(["live", "sarvam", "sarvam", "sarvam"]);
  });

  it("Wispr key alone gives Wispr STT with browser voice", async () => {
    process.env.WISPR_API_KEY = "x";
    const c = await load();
    expect([c.stt, c.tts, c.llm]).toEqual(["wispr", "browser", "mock"]);
  });

  it("STT_PROVIDER=wispr beats Sarvam for speech while Sarvam keeps voice and judge", async () => {
    process.env.SARVAM_API_KEY = "x";
    process.env.WISPR_API_KEY = "y";
    process.env.STT_PROVIDER = "wispr";
    const c = await load();
    expect([c.stt, c.tts, c.llm]).toEqual(["wispr", "sarvam", "sarvam"]);
  });

  it("explicit provider without key falls back with a notice", async () => {
    process.env.STT_PROVIDER = "wispr";
    const c = await load();
    expect(c.stt).toBe("mock");
    expect(c.notices[0]).toMatch(/WISPR_API_KEY not set/);
  });

  it("VAAKYA_MODE=mock forces demo buttons even with keys", async () => {
    process.env.SARVAM_API_KEY = "x";
    process.env.VAAKYA_MODE = "mock";
    const c = await load();
    expect([c.mode, c.stt, c.tts]).toEqual(["mock", "mock", "sarvam"]);
  });

  it("phone calling needs every Sarvam agent setting", async () => {
    const { callingConfig, CALLING_VARS } = await mod();
    expect(callingConfig().enabled).toBe(false);
    for (const v of CALLING_VARS) process.env[v] = "1";
    expect(callingConfig().enabled).toBe(true);
    delete process.env.SARVAM_CONNECTION_ID;
    expect(callingConfig().missing).toEqual(["SARVAM_CONNECTION_ID"]);
  });

  it("Supabase parts switch on independently", async () => {
    const { supabaseConfig } = await mod();
    process.env.SUPABASE_DB_URL = "postgresql://u:p@db.example.supabase.co:5432/postgres";
    expect(supabaseConfig().db).toMatch(/^postgresql:/);
    expect(supabaseConfig().storage).toBe(false);
    process.env.SUPABASE_URL = "https://x.supabase.co/";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "k";
    expect(supabaseConfig().storage).toBe(true);
    expect(supabaseConfig().url).toBe("https://x.supabase.co");
    process.env.SUPABASE_DB_URL = "not-a-url";
    expect(supabaseConfig().db).toBe("");
  });
});
