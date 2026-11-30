import "server-only";

export type SttProvider = "mock" | "sarvam" | "whisper" | "browser";
export type TtsProvider = "browser" | "sarvam" | "elevenlabs";
export type LlmProvider = "mock" | "anthropic";

const has = (name: string) => Boolean(process.env[name]?.trim());

function pick<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  const v = value?.trim().toLowerCase();
  return v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

export type ServiceStatus = { service: string; provider: string; live: boolean; note: string };

/**
 * Server-side provider config. Keys never leave the server; the client only learns provider names.
 *
 * Auto-detect: with no *_PROVIDER set, any API key present is used; with none, the app runs in
 * demo mode (demo buttons, browser voice, rules-only scoring). An explicit provider whose key is
 * missing also falls back, so the app always starts.
 */
export function providerConfig() {
  const notices: string[] = [];

  let stt: SttProvider =
    pick(process.env.STT_PROVIDER, ["mock", "sarvam", "whisper", "browser"] as const) ??
    (has("SARVAM_API_KEY") ? "sarvam" : has("OPENAI_API_KEY") ? "whisper" : "mock");
  let tts: TtsProvider =
    pick(process.env.TTS_PROVIDER, ["browser", "sarvam", "elevenlabs"] as const) ??
    (has("SARVAM_API_KEY") ? "sarvam" : has("ELEVENLABS_API_KEY") ? "elevenlabs" : "browser");
  let llm: LlmProvider =
    pick(process.env.LLM_PROVIDER, ["mock", "anthropic"] as const) ?? (has("ANTHROPIC_API_KEY") ? "anthropic" : "mock");

  // A provider without its key drops to the fallback so the demo never breaks.
  if (stt === "sarvam" && !has("SARVAM_API_KEY")) {
    stt = "mock";
    notices.push("SARVAM_API_KEY not set: using demo speech input.");
  }
  if (stt === "whisper" && !has("OPENAI_API_KEY")) {
    stt = "mock";
    notices.push("OPENAI_API_KEY not set: using demo speech input.");
  }
  if (tts === "sarvam" && !has("SARVAM_API_KEY")) {
    tts = "browser";
    notices.push("SARVAM_API_KEY not set: using browser voice.");
  }
  if (tts === "elevenlabs" && !has("ELEVENLABS_API_KEY")) {
    tts = "browser";
    notices.push("ELEVENLABS_API_KEY not set: using browser voice.");
  }
  if (llm === "anthropic" && (!has("ANTHROPIC_API_KEY") || !has("LLM_MODEL"))) {
    llm = "mock";
    notices.push(
      has("ANTHROPIC_API_KEY") ? "LLM_MODEL not set: rules-only scoring." : "ANTHROPIC_API_KEY not set: rules-only scoring.",
    );
  }

  // VAAKYA_MODE=mock forces demo input even with keys; otherwise live whenever real STT is available.
  const forcedMock = process.env.VAAKYA_MODE?.trim().toLowerCase() === "mock";
  if (forcedMock && stt !== "browser") stt = "mock";
  const mode: "mock" | "live" = stt === "mock" ? "mock" : "live";

  if (notices.length === 0 && stt === "mock" && tts === "browser" && llm === "mock") {
    notices.push("No API keys set: demo mode. Add keys to .env to go live.");
  }

  const services: ServiceStatus[] = [
    {
      service: "Speech to text",
      provider: stt,
      live: stt === "sarvam" || stt === "whisper",
      note: stt === "mock" ? "demo buttons (SARVAM_API_KEY or OPENAI_API_KEY not set)" : stt === "browser" ? "browser speech recognition" : "API",
    },
    {
      service: "Voice",
      provider: tts,
      live: tts !== "browser",
      note: tts === "browser" ? "browser voice (SARVAM_API_KEY or ELEVENLABS_API_KEY not set)" : "API",
    },
    {
      service: "Answer judge",
      provider: llm,
      live: llm === "anthropic",
      note: llm === "mock" ? "rules only (ANTHROPIC_API_KEY and LLM_MODEL not set)" : "API",
    },
  ];

  return { mode, stt, tts, llm, notices, services } as const;
}

export const AUDIO_DIR = process.env.AUDIO_STORAGE_DIR ?? "./storage/audio";
export const TTS_CACHE_DIR = "./storage/tts-cache";
