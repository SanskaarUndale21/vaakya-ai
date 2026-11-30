import { z } from "zod";
import { ApiError, handle, ok, parse, readJson } from "@/lib/api";
import { currentPatient, currentTherapist } from "@/lib/auth";
import { providerConfig } from "@/lib/adapters/config";
import { getTTS, synthesizeCached } from "@/lib/adapters/tts";
import { LANGS } from "@/lib/types";

const Body = z.object({ text: z.string().min(1).max(1000), lang: z.enum(LANGS) });

export const POST = handle(async (req: Request) => {
  if (!(await currentTherapist()) && !(await currentPatient())) throw new ApiError(401, "unauthorized", "Please log in");
  const { text, lang } = parse(Body, await readJson(req));
  const tts = getTTS(providerConfig().tts);
  if (!tts) return ok({ useBrowserTTS: true });
  try {
    const { audio, mime } = await synthesizeCached(tts, text, lang);
    return new Response(new Uint8Array(audio), { headers: { "Content-Type": mime, "Cache-Control": "private, max-age=86400" } });
  } catch (e) {
    // Spec 15: TTS failure falls back to browser speech silently.
    console.warn("TTS failed:", e instanceof Error ? e.message : "unknown");
    return ok({ useBrowserTTS: true });
  }
});
