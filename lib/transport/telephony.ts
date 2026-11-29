/**
 * TelephonyTransport: NOT IMPLEMENTED (out of scope for the prototype).
 *
 * How a real phone call would plug in:
 *
 * 1. A scheduler places an outbound call at Patient.callTime through a provider
 *    that supports bidirectional media streams (for example Exotel Voicebot
 *    streams or Twilio Media Streams). The provider opens a WebSocket to our
 *    server and sends 8 kHz mu-law audio frames in both directions.
 *
 * 2. speak(text, lang): synthesize with the same TTS adapter, asking for
 *    8 kHz mu-law output (Sarvam supports `mulaw` at 8000 Hz), and write the
 *    frames back down the socket. Resolve when the provider acknowledges the
 *    final "mark" event so the engine knows playback finished.
 *
 * 3. listen(timeoutSec): run server-side VAD (Silero, same 2.5 s end-of-speech
 *    rule as the browser) over incoming frames, buffer one utterance, send it to
 *    the STT adapter, and resolve with the transcript. Resolve null if no speech
 *    starts within timeoutSec.
 *
 * 4. end(): hang up via the provider's REST API.
 *
 * Because the session engine (lib/session/engine.ts) is pure and only emits
 * actions, the same runner loop used by the browser works unchanged.
 */
import type { Lang } from "@/lib/types";
import type { CallTransport, SpeechCapture } from "./types";

/* eslint-disable @typescript-eslint/no-unused-vars -- stub keeps the interface signature */
export class TelephonyTransport implements CallTransport {
  async speak(_text: string, _lang: Lang): Promise<void> {
    throw new Error("TelephonyTransport is not implemented in the prototype");
  }
  async listen(_timeoutSec: number): Promise<SpeechCapture | null> {
    throw new Error("TelephonyTransport is not implemented in the prototype");
  }
  async end(): Promise<void> {
    throw new Error("TelephonyTransport is not implemented in the prototype");
  }
}
