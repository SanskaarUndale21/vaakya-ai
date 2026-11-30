"use client";

/**
 * Microphone capture with voice activity detection.
 * End of utterance = 2.5 s of silence after speech: aphasia patients pause
 * mid-word, so a normal 0.5-0.8 s cut-off would chop their answers.
 * Silero VAD (via @ricky0123/vad-web, assets self-hosted in /vad) is tried
 * first; if it fails to load we fall back to a simple energy threshold.
 */

import { toWav16k } from "./wav";

export const END_OF_SPEECH_MS = 2500;

type VadEvents = { onSpeechStart: () => void; onSpeechEnd: () => void };

interface Vad {
  readonly kind: "silero" | "energy";
  start(ev: VadEvents): Promise<void>;
  stop(): Promise<void>;
  destroy(): Promise<void>;
}

class EnergyVad implements Vad {
  readonly kind = "energy" as const;
  private ctx: AudioContext;
  private analyser: AnalyserNode;
  private raf = 0;
  constructor(stream: MediaStream) {
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    src.connect(this.analyser);
  }
  async start(ev: VadEvents) {
    const buf = new Float32Array(this.analyser.fftSize);
    let speaking = false;
    let loudSince = 0;
    let quietSince = 0;
    // Calibrate the noise floor from the first 300 ms.
    let floor = 0.01;
    const t0 = performance.now();
    const tick = () => {
      this.analyser.getFloatTimeDomainData(buf);
      const rms = Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length);
      const now = performance.now();
      if (now - t0 < 300) floor = Math.max(floor, rms);
      const threshold = Math.max(0.02, floor * 2.5);
      if (rms > threshold) {
        quietSince = 0;
        if (!loudSince) loudSince = now;
        if (!speaking && now - loudSince > 150) {
          speaking = true;
          ev.onSpeechStart();
        }
      } else {
        loudSince = 0;
        if (speaking) {
          if (!quietSince) quietSince = now;
          if (now - quietSince > END_OF_SPEECH_MS) {
            speaking = false;
            ev.onSpeechEnd();
            return;
          }
        }
      }
      this.raf = requestAnimationFrame(tick);
    };
    if (this.ctx.state === "suspended") await this.ctx.resume();
    this.raf = requestAnimationFrame(tick);
  }
  async stop() {
    cancelAnimationFrame(this.raf);
  }
  async destroy() {
    cancelAnimationFrame(this.raf);
    await this.ctx.close().catch(() => undefined);
  }
}

class SileroVad implements Vad {
  readonly kind = "silero" as const;
  private events: VadEvents | null = null;
  private constructor(private vad: { start: () => Promise<void>; pause: () => Promise<void>; destroy: () => Promise<void> }) {}
  static async create(stream: MediaStream): Promise<SileroVad> {
    const { MicVAD } = await import("@ricky0123/vad-web");
    let self: SileroVad | null = null;
    const vad = await MicVAD.new({
      model: "legacy",
      baseAssetPath: "/vad/",
      onnxWASMBasePath: "/vad/",
      startOnLoad: false,
      redemptionMs: END_OF_SPEECH_MS,
      minSpeechMs: 200,
      getStream: async () => stream,
      pauseStream: async () => undefined,
      resumeStream: async () => stream,
      onSpeechStart: () => self?.events?.onSpeechStart(),
      onSpeechEnd: () => self?.events?.onSpeechEnd(),
    });
    self = new SileroVad(vad);
    return self;
  }
  async start(ev: VadEvents) {
    this.events = ev;
    await this.vad.start();
  }
  async stop() {
    this.events = null;
    await this.vad.pause();
  }
  async destroy() {
    await this.vad.destroy().catch(() => undefined);
  }
}

export type Utterance = { blob: Blob; mime: string; latencyMs: number | null };

export class Listener {
  private constructor(private stream: MediaStream, private vad: Vad) {}

  get vadKind() {
    return this.vad.kind;
  }

  static async open(): Promise<Listener> {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
    });
    let vad: Vad;
    try {
      vad = await SileroVad.create(stream);
    } catch (e) {
      console.warn("Silero VAD unavailable, using energy VAD", e);
      vad = new EnergyVad(stream);
    }
    return new Listener(stream, vad);
  }

  /** Record one utterance. Resolves null if no speech starts within timeoutSec. */
  listen(timeoutSec: number, onSpeechStart?: () => void): Promise<Utterance | null> {
    return new Promise((resolve) => {
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
      const rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      const t0 = performance.now();
      let latency: number | null = null;
      let done = false;
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

      const finish = async (speech: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        await this.vad.stop();
        rec.onstop = async () => {
          if (!speech) return resolve(null);
          const type = rec.mimeType || "audio/webm";
          const raw = new Blob(chunks, { type });
          // 16 kHz WAV for every STT provider; keep the original if the browser cannot decode it.
          const wav = await toWav16k(raw);
          resolve(wav ? { blob: wav, mime: "audio/wav", latencyMs: latency } : { blob: raw, mime: type, latencyMs: latency });
        };
        if (rec.state !== "inactive") rec.stop();
        else rec.onstop(new Event("stop"));
      };

      const timer = setTimeout(() => finish(false), timeoutSec * 1000);
      rec.start(250);
      void this.vad.start({
        onSpeechStart: () => {
          if (latency === null) latency = Math.round(performance.now() - t0);
          clearTimeout(timer);
          onSpeechStart?.();
        },
        onSpeechEnd: () => void finish(true),
      });
    });
  }

  async close() {
    await this.vad.destroy();
    this.stream.getTracks().forEach((t) => t.stop());
  }
}

/** Web Speech API fallback (lower quality, no audio kept). */
export function browserRecognize(lang: string, timeoutSec: number): Promise<string | null> {
  type Rec = {
    lang: string;
    interimResults: boolean;
    maxAlternatives: number;
    onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
    onerror: (() => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  };
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) return Promise.resolve(null);
  return new Promise((resolve) => {
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = false;
    r.maxAlternatives = 1;
    let text: string | null = null;
    const timer = setTimeout(() => r.stop(), (timeoutSec + 15) * 1000);
    r.onresult = (e) => (text = e.results[0]?.[0]?.transcript ?? null);
    r.onerror = () => undefined;
    r.onend = () => {
      clearTimeout(timer);
      resolve(text);
    };
    r.start();
  });
}

export function browserRecognitionAvailable() {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}
