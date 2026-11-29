"use client";

import type { Lang } from "@/lib/types";

const BROWSER_LANG: Record<Lang, string> = { kn: "kn-IN", hi: "hi-IN", mr: "mr-IN", en: "en-IN" };
const RATE = 0.85;

function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const tag = BROWSER_LANG[lang].toLowerCase();
  return (
    voices.find((v) => v.lang.toLowerCase() === tag) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(lang)) ??
    // Many machines have no Kannada/Marathi voice; Hindi reads romanized Indian text best.
    voices.find((v) => v.lang.toLowerCase().startsWith("hi")) ??
    voices.find((v) => v.lang.toLowerCase() === "en-in")
  );
}

export function speakBrowser(text: string, lang: Lang): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = BROWSER_LANG[lang];
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.rate = RATE;
    // Safety net: some browsers never fire onend.
    const timer = setTimeout(resolve, 1500 + text.length * 120);
    u.onend = u.onerror = () => {
      clearTimeout(timer);
      resolve();
    };
    window.speechSynthesis.speak(u);
  });
}

let currentAudio: HTMLAudioElement | null = null;

/** Server TTS when configured, browser speechSynthesis otherwise or on any failure (spec 15). */
export async function speak(text: string, lang: Lang, useServer: boolean): Promise<void> {
  if (useServer) {
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang }),
      });
      if (res.ok && (res.headers.get("content-type") ?? "").startsWith("audio/")) {
        const url = URL.createObjectURL(await res.blob());
        await new Promise<void>((resolve) => {
          const a = new Audio(url);
          currentAudio = a;
          a.onended = a.onerror = () => resolve();
          a.play().catch(() => resolve());
        });
        URL.revokeObjectURL(url);
        return;
      }
    } catch {
      /* fall through to browser speech */
    }
  }
  await speakBrowser(text, lang);
}

export function stopSpeaking() {
  currentAudio?.pause();
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
