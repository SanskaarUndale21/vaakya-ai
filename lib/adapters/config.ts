import "server-only";

export type SttProvider = "mock" | "sarvam" | "wispr" | "browser";
export type TtsProvider = "browser" | "sarvam";
export type LlmProvider = "mock" | "sarvam";

const has = (name: string) => Boolean(process.env[name]?.trim());
const env = (name: string) => process.env[name]?.trim() ?? "";

function pick<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  const v = value?.trim().toLowerCase();
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

export type ServiceStatus = { service: string; provider: string; live: boolean; note: string };

/** Sarvam Voice Agents outbound calling: every field must be set, otherwise calling is off. */
export const CALLING_VARS = [
  "SARVAM_AGENT_API_KEY",
  "SARVAM_ORG_ID",
  "SARVAM_WORKSPACE_ID",
  "SARVAM_AGENT_APP_ID",
  "SARVAM_AGENT_APP_VERSION",
  "SARVAM_CONNECTION_ID",
  "SARVAM_AGENT_PHONE_NUMBER",
] as const;

export function callingConfig() {
  const missing = CALLING_VARS.filter((v) => !has(v));
  return {
    enabled: missing.length === 0,
    missing,
    apiKey: env("SARVAM_AGENT_API_KEY"),
    orgId: env("SARVAM_ORG_ID"),
    workspaceId: env("SARVAM_WORKSPACE_ID"),
    appId: env("SARVAM_AGENT_APP_ID"),
    appVersion: Number(env("SARVAM_AGENT_APP_VERSION")) || 1,
    connectionId: env("SARVAM_CONNECTION_ID"),
    agentPhone: env("SARVAM_AGENT_PHONE_NUMBER"),
    /** Public URL of this server so Sarvam can post call results back. Optional. */
    publicBaseUrl: env("PUBLIC_BASE_URL").replace(/\/+$/, ""),
  };
}

/** Supabase: Postgres for data, Storage for recordings. Each part is independent and optional. */
export function supabaseConfig() {
  const dbUrl = env("SUPABASE_DB_URL");
  return {
    db: /^postgres(ql)?:\/\//.test(dbUrl) ? dbUrl : "",
    url: env("SUPABASE_URL").replace(/\/+$/, ""),
    serviceKey: env("SUPABASE_SERVICE_ROLE_KEY"),
    bucket: env("SUPABASE_BUCKET") || "vaakya-audio",
    get storage() {
      return Boolean(this.url && this.serviceKey);
    },
  };
}

/**
 * Server-side provider config. Keys never leave the server; the client only learns provider names.
 *
 * Auto-detect: with no *_PROVIDER set, any API key present is used; with none, the app runs in
 * demo mode (demo buttons, browser voice, rules-only scoring, local SQLite + disk). An explicit
 * provider whose key is missing also falls back, so the app always starts.
 */
export function providerConfig() {
  const notices: string[] = [];

  let stt: SttProvider =
    pick(process.env.STT_PROVIDER, ["mock", "sarvam", "wispr", "browser"] as const) ??
    (has("SARVAM_API_KEY") ? "sarvam" : has("WISPR_API_KEY") ? "wispr" : "mock");
  let tts: TtsProvider = pick(process.env.TTS_PROVIDER, ["browser", "sarvam"] as const) ?? (has("SARVAM_API_KEY") ? "sarvam" : "browser");
  let llm: LlmProvider = pick(process.env.LLM_PROVIDER, ["mock", "sarvam"] as const) ?? (has("SARVAM_API_KEY") ? "sarvam" : "mock");

  // A provider without its key drops to the fallback so the demo never breaks.
  if (stt === "sarvam" && !has("SARVAM_API_KEY")) {
    stt = "mock";
    notices.push("SARVAM_API_KEY not set: using demo speech input.");
  }
  if (stt === "wispr" && !has("WISPR_API_KEY")) {
    stt = "mock";
    notices.push("WISPR_API_KEY not set: using demo speech input.");
  }
  if (tts === "sarvam" && !has("SARVAM_API_KEY")) {
    tts = "browser";
    notices.push("SARVAM_API_KEY not set: using browser voice.");
  }
  if (llm === "sarvam" && !has("SARVAM_API_KEY")) {
    llm = "mock";
    notices.push("SARVAM_API_KEY not set: rules-only scoring.");
  }

  // VAAKYA_MODE=mock forces demo input even with keys; otherwise live whenever real STT is available.
  const forcedMock = process.env.VAAKYA_MODE?.trim().toLowerCase() === "mock";
  if (forcedMock && stt !== "browser") stt = "mock";
  const mode: "mock" | "live" = stt === "mock" ? "mock" : "live";

  if (notices.length === 0 && stt === "mock" && tts === "browser" && llm === "mock") {
    notices.push("No API keys set: demo mode. Add SARVAM_API_KEY to .env to go live.");
  }

  const calling = callingConfig();
  const sb = supabaseConfig();
  const services: ServiceStatus[] = [
    {
      service: "Speech to text",
      provider: stt,
      live: stt === "sarvam" || stt === "wispr",
      note: stt === "mock" ? "demo buttons (SARVAM_API_KEY not set)" : stt === "browser" ? "browser speech recognition" : "API",
    },
    { service: "Voice", provider: tts, live: tts !== "browser", note: tts === "browser" ? "browser voice (SARVAM_API_KEY not set)" : "API" },
    { service: "Answer judge", provider: llm, live: llm !== "mock", note: llm === "mock" ? "rules only (SARVAM_API_KEY not set)" : "API" },
    {
      service: "Phone calls",
      provider: "sarvam voice agent",
      live: calling.enabled,
      note: calling.enabled ? "API" : `off (${calling.missing.length} SARVAM_AGENT settings not set)`,
    },
    {
      service: "Database",
      provider: sb.db ? "supabase" : "sqlite",
      live: Boolean(sb.db),
      note: sb.db ? "API" : "local SQLite file (SUPABASE_DB_URL not set)",
    },
    {
      service: "Recordings",
      provider: sb.storage ? "supabase storage" : "disk",
      live: sb.storage,
      note: sb.storage ? "API" : "local disk (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set)",
    },
  ];

  return { mode, stt, tts, llm, notices, services } as const;
}

/** Serverless hosts (Vercel) only allow writes under /tmp; files there are short-lived caches. */
const STORAGE_ROOT = process.env.VERCEL ? "/tmp/vaakya" : "./storage";
export const AUDIO_DIR = process.env.AUDIO_STORAGE_DIR?.trim() || `${STORAGE_ROOT}/audio`;
export const TTS_CACHE_DIR = `${STORAGE_ROOT}/tts-cache`;
