import "server-only";
import type { Lang } from "@/lib/types";
import type { SttProvider } from "./config";

export type SttResult = { transcript: string; confidence?: number; language?: string };

export interface SpeechToText {
  readonly name: SttProvider;
  transcribe(audio: Buffer, mime: string, preferred: Lang, known: Lang[]): Promise<SttResult>;
}

const STT_TIMEOUT_MS = 8000;
const BCP47: Record<Lang, string> = { kn: "kn-IN", hi: "hi-IN", mr: "mr-IN", en: "en-IN" };

function fileFrom(audio: Buffer, mime: string) {
  const ext = mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : mime.includes("mp4") ? "m4a" : "webm";
  return new File([new Uint8Array(audio)], `turn.${ext}`, { type: mime || "audio/webm" });
}

/** Sarvam saaras: Indian languages with a code-mix mode, which is exactly how patients speak. */
export class SarvamSTT implements SpeechToText {
  readonly name = "sarvam" as const;
  async transcribe(audio: Buffer, mime: string, preferred: Lang, known: Lang[]): Promise<SttResult> {
    const fd = new FormData();
    fd.append("file", fileFrom(audio, mime));
    fd.append("model", "saaras:v4");
    fd.append("mode", "codemix");
    // One known language: pin it. Several: let Sarvam detect, since patients switch mid-sentence.
    fd.append("language_code", known.length > 1 ? "unknown" : BCP47[preferred]);
    const res = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": process.env.SARVAM_API_KEY ?? "" },
      body: fd,
      signal: AbortSignal.timeout(STT_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Sarvam STT ${res.status}`);
    const json = (await res.json()) as { transcript?: string; language_code?: string | null; language_probability?: number };
    return {
      transcript: json.transcript ?? "",
      // Sarvam has no per-utterance confidence; language probability is the closest signal.
      confidence: json.language_probability ?? undefined,
      language: json.language_code?.slice(0, 2) ?? undefined,
    };
  }
}

/** OpenAI Whisper. verbose_json gives per-segment avg_logprob, which we turn into a 0..1 confidence. */
export class WhisperSTT implements SpeechToText {
  readonly name = "whisper" as const;
  async transcribe(audio: Buffer, mime: string, preferred: Lang, known: Lang[]): Promise<SttResult> {
    const fd = new FormData();
    fd.append("file", fileFrom(audio, mime));
    fd.append("model", "whisper-1");
    fd.append("response_format", "verbose_json");
    if (known.length === 1) fd.append("language", preferred);
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY ?? ""}` },
      body: fd,
      signal: AbortSignal.timeout(STT_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Whisper STT ${res.status}`);
    const json = (await res.json()) as { text?: string; language?: string; segments?: { avg_logprob: number }[] };
    const segs = json.segments ?? [];
    const confidence = segs.length ? Math.exp(segs.reduce((s, x) => s + x.avg_logprob, 0) / segs.length) : undefined;
    return { transcript: json.text ?? "", confidence, language: json.language };
  }
}

export function getSTT(provider: SttProvider): SpeechToText | null {
  if (provider === "sarvam") return new SarvamSTT();
  if (provider === "whisper") return new WhisperSTT();
  return null; // mock and browser transcripts arrive as text from the client
}
