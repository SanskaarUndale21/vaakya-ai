import "server-only";

export type SttProvider = "mock" | "sarvam" | "whisper" | "browser";
export type TtsProvider = "browser" | "sarvam" | "elevenlabs";
export type LlmProvider = "mock" | "anthropic";

function pick<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(value ?? "") ? (value as T) : fallback;
}

/** Server-side provider config. Keys never leave the server; the client only learns provider names. */
export function providerConfig() {
  const mode = process.env.VAAKYA_MODE === "live" ? "live" : "mock";
  let stt = pick(process.env.STT_PROVIDER, ["mock", "sarvam", "whisper", "browser"] as const, "mock");
  let tts = pick(process.env.TTS_PROVIDER, ["browser", "sarvam", "elevenlabs"] as const, "browser");
  let llm = pick(process.env.LLM_PROVIDER, ["mock", "anthropic"] as const, "mock");
  const notices: string[] = [];

  // A provider without its key quietly drops to the mock so the demo never breaks.
  if (stt === "sarvam" && !process.env.SARVAM_API_KEY) {
    stt = "mock";
    notices.push("SARVAM_API_KEY missing: using demo speech input.");
  }
  if (stt === "whisper" && !process.env.OPENAI_API_KEY) {
    stt = "mock";
    notices.push("OPENAI_API_KEY missing: using demo speech input.");
  }
  if (tts === "sarvam" && !process.env.SARVAM_API_KEY) {
    tts = "browser";
    notices.push("SARVAM_API_KEY missing: using browser voice.");
  }
  if (tts === "elevenlabs" && !process.env.ELEVENLABS_API_KEY) {
    tts = "browser";
    notices.push("ELEVENLABS_API_KEY missing: using browser voice.");
  }
  if (llm === "anthropic" && (!process.env.ANTHROPIC_API_KEY || !process.env.LLM_MODEL)) {
    llm = "mock";
    notices.push("ANTHROPIC_API_KEY or LLM_MODEL missing: rules-only scoring.");
  }

  if (mode === "mock") {
    stt = stt === "browser" ? "browser" : "mock";
  }
  return { mode, stt, tts, llm, notices } as const;
}

export const AUDIO_DIR = process.env.AUDIO_STORAGE_DIR ?? "./storage/audio";
export const TTS_CACHE_DIR = "./storage/tts-cache";
