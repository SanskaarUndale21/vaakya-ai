import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Lang } from "@/lib/types";
import { TTS_CACHE_DIR, type TtsProvider } from "./config";

export type TtsAudio = { audio: Buffer; mime: string };

export interface TextToSpeech {
  readonly name: TtsProvider;
  readonly voice: string;
  synthesize(text: string, lang: Lang): Promise<TtsAudio>;
}

/** Slow, warm delivery for people with aphasia (spec: about 0.85x). */
const SPEAKING_RATE = 0.85;
const BCP47: Record<Lang, string> = { kn: "kn-IN", hi: "hi-IN", mr: "mr-IN", en: "en-IN" };

export class SarvamTTS implements TextToSpeech {
  readonly name = "sarvam" as const;
  readonly voice = process.env.SARVAM_TTS_SPEAKER ?? "priya";
  async synthesize(text: string, lang: Lang): Promise<TtsAudio> {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: { "api-subscription-key": process.env.SARVAM_API_KEY ?? "", "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        language_code: BCP47[lang],
        model: "bulbul:v3",
        speaker: this.voice,
        pace: SPEAKING_RATE,
        output_audio_codec: "mp3",
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Sarvam TTS ${res.status}`);
    const json = (await res.json()) as { audios?: string[] };
    if (!json.audios?.[0]) throw new Error("Sarvam TTS returned no audio");
    return { audio: Buffer.from(json.audios[0], "base64"), mime: "audio/mpeg" };
  }
}

export class ElevenLabsTTS implements TextToSpeech {
  readonly name = "elevenlabs" as const;
  readonly voice = process.env.ELEVENLABS_VOICE_ID ?? "21m00Tcm4TlvDq8ikWAM";
  async synthesize(text: string): Promise<TtsAudio> {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${this.voice}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY ?? "", "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.6, similarity_boost: 0.75, speed: SPEAKING_RATE },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`ElevenLabs TTS ${res.status}`);
    return { audio: Buffer.from(await res.arrayBuffer()), mime: "audio/mpeg" };
  }
}

export function getTTS(provider: TtsProvider): TextToSpeech | null {
  if (provider === "sarvam") return new SarvamTTS();
  if (provider === "elevenlabs") return new ElevenLabsTTS();
  return null; // browser speechSynthesis
}

/** Synthesize with an on-disk cache keyed by text + language + voice; spoken lines repeat a lot. */
export async function synthesizeCached(tts: TextToSpeech, text: string, lang: Lang): Promise<TtsAudio> {
  const key = createHash("sha256").update(`${tts.name}|${tts.voice}|${lang}|${text}`).digest("hex");
  const file = path.join(TTS_CACHE_DIR, `${key}.mp3`);
  try {
    return { audio: await readFile(file), mime: "audio/mpeg" };
  } catch {
    const out = await tts.synthesize(text, lang);
    await mkdir(TTS_CACHE_DIR, { recursive: true });
    await writeFile(file, out.audio);
    return out;
  }
}
