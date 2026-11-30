import "server-only";
import type { Lang } from "@/lib/types";
import type { SttProvider } from "./config";

export type SttResult = { transcript: string; confidence?: number; language?: string };

export interface SpeechToText {
  readonly name: SttProvider;
  /** hints: words we expect for the current item (accepted answers), used as vocabulary context. */
  transcribe(audio: Buffer, mime: string, preferred: Lang, known: Lang[], hints?: string[]): Promise<SttResult>;
}

const STT_TIMEOUT_MS = 8000;
const BCP47: Record<Lang, string> = { kn: "kn-IN", hi: "hi-IN", mr: "mr-IN", en: "en-IN" };

function fileFrom(audio: Buffer, mime: string) {
  const ext = mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : mime.includes("mp4") ? "m4a" : "webm";
  return new File([new Uint8Array(audio)], `turn.${ext}`, { type: mime || "audio/wav" });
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

/**
 * Wispr Flow Voice API (REST, whole clip). Takes base64 16 kHz WAV only, so the web and phone
 * clients record 16 kHz mono WAV. The current item's accepted answers go in as dictionary context,
 * which nudges recognition toward the words we are listening for.
 */
export class WisprSTT implements SpeechToText {
  readonly name = "wispr" as const;
  async transcribe(audio: Buffer, mime: string, _preferred: Lang, known: Lang[], hints: string[] = []): Promise<SttResult> {
    if (!mime.includes("wav")) throw new Error("Wispr Flow needs 16 kHz WAV audio");
    const res = await fetch("https://platform-api.wisprflow.ai/api/v1/dash/api", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WISPR_API_KEY ?? ""}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        audio: audio.toString("base64"),
        language: known,
        context: { app: { name: "Vaakya.ai", type: "other" }, dictionary_context: hints.slice(0, 50) },
      }),
      signal: AbortSignal.timeout(STT_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Wispr STT ${res.status}`);
    const json = (await res.json()) as { text?: string; detected_language?: string | null };
    return { transcript: json.text ?? "", language: json.detected_language?.slice(0, 2) ?? undefined };
  }
}

export function getSTT(provider: SttProvider): SpeechToText | null {
  if (provider === "sarvam") return new SarvamSTT();
  if (provider === "wispr") return new WisprSTT();
  return null; // mock and browser transcripts arrive as text from the client
}
