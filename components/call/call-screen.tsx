"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronLeft, Mic, MicOff, Phone, PhoneOff, Volume2 } from "lucide-react";
import { VaakyaMark } from "@/components/brand";
import { browserRecognitionAvailable, browserRecognize, Listener } from "@/lib/client/listener";
import { speak, stopSpeaking } from "@/lib/client/voice";
import type { Intent } from "@/lib/intents";
import { DEMO_BUTTONS, demoUtterance, type DemoAction } from "@/lib/session/demo";
import { createEngine, step, type Action, type EngineContext, type EngineEvent, type EngineState } from "@/lib/session/engine";
import type { CatalogItem, Lang, MatchResult } from "@/lib/types";
import { cn } from "@/lib/utils";

type PatientProps = {
  id: string;
  name: string;
  caregiverName: string | null;
  caregiverPhone: string | null;
  preferredLanguage: string;
};

type Screen = "pre" | "starting" | "live" | "done" | "redflag" | "micdenied" | "error";
type Mode = "idle" | "speaking" | "listening" | "thinking";

type TurnResponse = {
  transcript: string;
  confidence?: number;
  language?: string;
  intent: Intent;
  match: (MatchResult & { judgedBy: "rules" | "llm" }) | null;
  audioPath: string | null;
  sttError: boolean;
};

const BCP47: Record<Lang, string> = { kn: "kn-IN", hi: "hi-IN", mr: "mr-IN", en: "en-IN" };

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return res.json();
}

export function CallScreen({
  patient,
  demoMode: demoInitially,
  sttProvider,
  notices,
  backHref = "/dashboard",
}: {
  patient: PatientProps;
  demoMode: boolean;
  sttProvider: string;
  notices: string[];
  /** Where "back" goes: the therapist dashboard or the patient home. */
  backHref?: string;
}) {
  const [screen, setScreen] = useState<Screen>("pre");
  const [mode, setMode] = useState<Mode>("idle");
  const [demoMode, setDemoMode] = useState(demoInitially);
  const [item, setItem] = useState<{ emoji: string; label: string } | null>(null);
  const [progress, setProgress] = useState({ index: 0, total: 0 });
  const [caption, setCaption] = useState("");
  const [heard, setHeard] = useState("");
  const [notice, setNotice] = useState<string | null>(notices[0] ?? null);
  const [correct, setCorrect] = useState(0);
  const [awaiting, setAwaiting] = useState(false);

  const engine = useRef<EngineState | null>(null);
  const sessionId = useRef<string | null>(null);
  const ttsServer = useRef(false);
  const listener = useRef<Listener | null>(null);
  const userEnded = useRef(false);
  const busy = useRef(false);
  const sttFailures = useRef(0);
  const useBrowserStt = useRef(sttProvider === "browser");
  const listenTimeout = useRef(10);
  const demoRef = useRef(demoMode);
  useEffect(() => {
    demoRef.current = demoMode;
  }, [demoMode]);

  const lang = patient.preferredLanguage as Lang;
  const firstName = patient.name.split(/\s+/)[0];

  useEffect(
    () => () => {
      stopSpeaking();
      void listener.current?.close();
    },
    [],
  );

  const currentItem = (): CatalogItem | undefined => {
    const s = engine.current;
    if (!s || (s.phase !== "WARMUP" && s.phase !== "EXERCISE")) return undefined;
    return s.items[s.index];
  };

  const postTurn = async (fields: Record<string, string>, audio?: Blob): Promise<TurnResponse> => {
    const fd = new FormData();
    const it = currentItem();
    if (it) fd.append("itemId", it.id);
    fd.append("hintLevel", String(engine.current?.item.hintLevel ?? 0));
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    if (audio) fd.append("audio", audio, audio.type.includes("wav") ? "turn.wav" : "turn.webm");
    const res = await fetch(`/api/sessions/${sessionId.current}/turn`, { method: "POST", body: fd });
    if (!res.ok) throw new Error(`turn ${res.status}`);
    return res.json();
  };

  // Forward declaration so listen() can re-enter dispatch.
  const dispatchRef = useRef<(ev: EngineEvent) => Promise<void>>(async () => undefined);

  const handleServerTurn = useCallback(async (r: TurnResponse, latencyMs?: number | null) => {
    setHeard(r.transcript || "…");
    if (r.sttError) {
      sttFailures.current += 1;
      if (sttFailures.current >= 2) {
        // Spec 15: after two failures switch this session to browser STT (or demo controls).
        if (browserRecognitionAvailable()) {
          useBrowserStt.current = true;
          setNotice("Connection problem: switched to the browser's speech recognition.");
        } else {
          setDemoMode(true);
          setNotice("Connection problem: switched to demo controls.");
        }
      }
    } else {
      sttFailures.current = 0;
    }
    await dispatchRef.current({
      type: "SPEECH_RESULT",
      transcript: r.transcript,
      confidence: r.sttError ? 0 : r.confidence,
      language: r.language,
      audioPath: r.audioPath ?? undefined,
      latencyMs: latencyMs ?? undefined,
      intent: r.intent,
      match: r.match ?? undefined,
    });
  }, []);

  const liveListen = useCallback(
    async (timeoutSec: number) => {
      try {
        if (useBrowserStt.current) {
          const text = await browserRecognize(BCP47[lang], timeoutSec);
          if (userEnded.current) return;
          if (!text) return void (await dispatchRef.current({ type: "SILENCE_TIMEOUT" }));
          setMode("thinking");
          return void (await handleServerTurn(await postTurn({ browserTranscript: text })));
        }
        if (!listener.current) listener.current = await Listener.open();
        const utt = await listener.current.listen(timeoutSec, () => setHeard("(listening…)"));
        if (userEnded.current) return;
        if (!utt) return void (await dispatchRef.current({ type: "SILENCE_TIMEOUT" }));
        setMode("thinking");
        await handleServerTurn(await postTurn({}, utt.blob), utt.latencyMs);
      } catch (e) {
        console.warn("listen failed", e);
        if (userEnded.current) return;
        sttFailures.current += 1;
        await handleServerTurn({
          transcript: "",
          confidence: 0,
          intent: "answer",
          match: { verdict: "unclear", score: 0, reason: "network problem", judgedBy: "rules" },
          audioPath: null,
          sttError: true,
        });
      }
    },
    // postTurn reads refs only
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, handleServerTurn],
  );

  const runActions = useCallback(
    async (actions: Action[]) => {
      for (const a of actions) {
        if (userEnded.current && (a.type === "speak" || a.type === "listen" || a.type === "show_item")) continue;
        switch (a.type) {
          case "speak":
            setMode("speaking");
            setCaption(a.text);
            await speak(a.text, a.lang, ttsServer.current);
            break;
          case "show_item": {
            const it = a.itemId ? engine.current?.items.find((i) => i.id === a.itemId) : undefined;
            setItem(it ? { emoji: it.imageEmoji ?? "🙂", label: it.englishName } : null);
            setProgress({ index: a.index, total: a.total });
            setHeard("");
            break;
          }
          case "listen":
            setMode("listening");
            listenTimeout.current = a.timeoutSec;
            setAwaiting(true);
            if (!demoRef.current) void liveListen(a.timeoutSec);
            break;
          case "save_attempt":
            if (a.attempt.exerciseType !== "warmup" && a.attempt.finalScore === "correct") setCorrect((c) => c + 1);
            await postJson(`/api/sessions/${sessionId.current}/attempts`, a.attempt).catch(() =>
              setNotice("Could not save one answer. The call continues."),
            );
            break;
          case "raise_flag":
            await postJson(`/api/sessions/${sessionId.current}/flags`, a.flag).catch(() => undefined);
            break;
          case "show_red_flag":
            setScreen("redflag");
            break;
          case "end_session":
            await postJson(`/api/sessions/${sessionId.current}/end`, {
              status: a.status,
              endReason: a.endReason,
              activeSeconds: a.activeSeconds,
            }).catch(() => undefined);
            setCorrect(a.correctCount);
            setMode("idle");
            setAwaiting(false);
            setScreen((s) => (s === "redflag" || a.status === "red_flag" ? "redflag" : "done"));
            void listener.current?.close();
            listener.current = null;
            break;
        }
      }
    },
    [liveListen],
  );

  const dispatch = useCallback(
    async (ev: EngineEvent) => {
      if (!engine.current) return;
      setAwaiting(false);
      const out = step(engine.current, { ...ev, now: Date.now() } as EngineEvent);
      engine.current = out.state;
      await runActions(out.actions);
    },
    [runActions],
  );
  useEffect(() => {
    dispatchRef.current = dispatch;
  }, [dispatch]);

  const start = async () => {
    setScreen("starting");
    userEnded.current = false;
    if (!demoMode && !useBrowserStt.current) {
      try {
        listener.current = await Listener.open();
      } catch {
        setScreen("micdenied");
        return;
      }
    }
    try {
      const res = (await postJson("/api/sessions", { patientId: patient.id })) as {
        sessionId: string;
        items: CatalogItem[];
        ctx: EngineContext;
        providers: { tts: string; notices: string[] };
      };
      sessionId.current = res.sessionId;
      ttsServer.current = res.providers.tts !== "browser";
      if (res.providers.notices[0]) setNotice(res.providers.notices[0]);
      engine.current = createEngine(res.ctx, res.items);
      setScreen("live");
      await dispatch({ type: "START" });
    } catch {
      setScreen("error");
    }
  };

  const onDemo = async (action: DemoAction) => {
    if (busy.current || !awaiting) return;
    busy.current = true;
    setAwaiting(false);
    try {
      const utt = demoUtterance(action, currentItem(), lang, firstName);
      if (utt.kind === "silence") {
        setHeard("(silence)");
        await dispatch({ type: "SILENCE_TIMEOUT" });
        return;
      }
      setHeard(utt.transcript);
      setMode("thinking");
      if (!currentItem()) {
        // Consent and fatigue questions have no item to score; the engine reads yes/no itself.
        await dispatch({ type: "SPEECH_RESULT", transcript: utt.transcript, confidence: utt.confidence });
      } else {
        const r = await postTurn({ mockTranscript: utt.transcript, mockConfidence: String(utt.confidence) });
        await handleServerTurn(r, 1800);
      }
    } finally {
      busy.current = false;
    }
  };

  const endCall = async () => {
    userEnded.current = true;
    stopSpeaking();
    await dispatch({ type: "USER_END_BUTTON" });
  };

  /* ---------------------------------------------------------------- */

  if (screen === "redflag") {
    return (
      <main className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 overflow-y-auto bg-danger p-6 text-center text-white" role="alertdialog" aria-labelledby="rf-title">
        <AlertTriangle className="size-24" aria-hidden />
        <h1 id="rf-title" className="text-6xl font-bold">Call 108</h1>
        <p className="max-w-md text-[28px] leading-snug">Practice has stopped. If {firstName} is not well, call an ambulance now.</p>
        <a href="tel:108" className="flex min-h-24 w-full max-w-md items-center justify-center gap-4 rounded-3xl bg-white font-display text-4xl font-bold text-danger shadow-2xl focus-visible:outline-4 focus-visible:outline-haldi">
          <Phone className="size-10" aria-hidden /> Call 108
        </a>
        {patient.caregiverPhone && (
          <a href={`tel:${patient.caregiverPhone.replace(/\s/g, "")}`} className="text-[28px] underline underline-offset-4">
            {patient.caregiverName ?? "Caregiver"}: {patient.caregiverPhone}
          </a>
        )}
        <Link href={backHref} className="text-lg underline opacity-80">Back</Link>
      </main>
    );
  }

  const ringColor = mode === "speaking" ? "text-neel" : mode === "listening" ? "text-ok" : mode === "thinking" ? "text-haldi" : "text-muted-foreground";

  return (
    <main className="flex min-h-dvh w-full flex-col bg-background text-[28px]">
      <header className="flex h-14 items-center justify-between border-b bg-card px-4 text-base">
        <Link href={backHref} className="inline-flex items-center gap-1 rounded-md font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          <ChevronLeft className="size-5" aria-hidden /> {backHref === "/patient" ? "Home" : "Dashboard"}
        </Link>
        <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-sm font-medium text-muted-foreground">
          <span aria-hidden className={cn("size-2 rounded-full", demoMode ? "bg-haldi" : "bg-ok")} />
          {demoMode ? "Demo mode" : "Live microphone"}
        </span>
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-6">
        {notice && (
          <p role="status" className="rounded-xl bg-haldi-soft px-4 py-3 text-base text-haldi-ink">
            {notice}
          </p>
        )}

        {screen === "pre" || screen === "starting" ? (
          <section className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
            <div className="flex flex-col items-center">
              <VaakyaMark className="size-16 text-neel" />
              <p className="mt-6 text-xl text-muted-foreground">Today&apos;s practice for</p>
              <h1 className="mt-1 text-5xl font-semibold sm:text-6xl">{patient.name}</h1>
            </div>
            <button
              onClick={start}
              disabled={screen === "starting"}
              className="flex min-h-24 w-full items-center justify-center gap-4 rounded-full bg-neel font-display text-4xl font-semibold text-white shadow-[0_18px_40px_-18px_rgb(28_37_102/0.9)] transition hover:bg-neel/90 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-haldi disabled:opacity-60 dark:text-neel-deep"
            >
              <Phone className="size-10" aria-hidden />
              {screen === "starting" ? "Connecting…" : "Start practice"}
            </button>
            <p className="text-lg text-muted-foreground">
              {demoMode ? "Demo controls will appear during the call." : "We will ask to use the microphone."}
            </p>
          </section>
        ) : screen === "micdenied" ? (
          <section className="flex flex-1 flex-col items-center justify-center gap-6 text-center" role="alert">
            <span className="flex size-28 items-center justify-center rounded-full bg-danger-soft">
              <MicOff className="size-14 text-danger" aria-hidden />
            </span>
            <h1 className="text-4xl font-semibold">Microphone is blocked</h1>
            <p className="text-xl leading-relaxed">Tap the lock icon next to the web address, allow the microphone, then reload this page.</p>
            <button onClick={() => location.reload()} className="min-h-20 w-full rounded-full bg-neel font-display text-3xl font-semibold text-white dark:text-neel-deep">Reload</button>
            <button onClick={() => { setDemoMode(true); setScreen("pre"); }} className="min-h-20 w-full rounded-full border-2 border-neel text-2xl font-medium text-neel">
              Use demo controls instead
            </button>
          </section>
        ) : screen === "error" ? (
          <section className="flex flex-1 flex-col items-center justify-center gap-6 text-center" role="alert">
            <h1 className="text-4xl font-semibold">Could not start the call</h1>
            <p className="text-xl">Please check the internet connection and try again.</p>
            <button onClick={() => setScreen("pre")} className="min-h-20 w-full rounded-full bg-neel font-display text-3xl font-semibold text-white dark:text-neel-deep">Try again</button>
          </section>
        ) : screen === "done" ? (
          <section className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
            <span className="flex size-44 items-center justify-center rounded-full bg-haldi-soft text-8xl" aria-hidden>🌼</span>
            <h1 className="text-6xl font-semibold">Well done!</h1>
            <p className="text-[28px] leading-snug">Practice saved. {correct} {correct === 1 ? "word" : "words"} named correctly.</p>
            <Link href={backHref} className="flex min-h-24 w-full items-center justify-center rounded-full bg-neel font-display text-4xl font-semibold text-white dark:text-neel-deep">
              Close
            </Link>
          </section>
        ) : (
          <section className="flex flex-1 flex-col items-center gap-5">
            <div className="w-full">
              <div className="flex gap-1.5" aria-hidden>
                {Array.from({ length: progress.total }).map((_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "h-2 flex-1 rounded-full transition-colors",
                      i < progress.index ? "bg-neel" : i === progress.index && item ? "bg-haldi" : "bg-muted-foreground/20",
                    )}
                  />
                ))}
              </div>
              <p className="mt-2 text-center text-lg text-muted-foreground" aria-label={item ? `Item ${progress.index + 1} of ${progress.total}` : undefined}>
                {item ? `Item ${progress.index + 1} of ${progress.total}` : "Hello"}
              </p>
            </div>

            <div className={cn("relative size-72 sm:size-80", ringColor)}>
              <div className="voice-ring" data-mode={mode} aria-hidden>
                {Array.from({ length: 44 }).map((_, i) => (
                  <i key={i} style={{ transform: `rotate(${i * (360 / 44)}deg)` }}>
                    <b style={{ animationDelay: `${((i * 7) % 11) * 0.1}s` }} />
                  </i>
                ))}
              </div>
              <div
                className={cn(
                  "absolute inset-10 flex items-center justify-center rounded-full border-4 bg-card shadow-[0_30px_60px_-30px_rgb(28_37_102/0.55)] transition-colors",
                  mode === "speaking" ? "border-neel" : mode === "listening" ? "border-ok" : mode === "thinking" ? "border-haldi" : "border-border",
                  mode === "idle" && "breathe",
                )}
              >
                <span className="text-[120px] leading-none sm:text-[136px]" role="img" aria-label={item?.label ?? "Vaakya"}>
                  {item?.emoji ?? "🙏"}
                </span>
              </div>
            </div>

            <p className={cn("flex min-h-8 items-center gap-2 text-xl font-semibold", ringColor)} aria-live="polite">
              {mode === "listening" ? <><Mic className="size-6" aria-hidden /> Listening…</> : mode === "speaking" ? <><Volume2 className="size-6" aria-hidden /> Vaakya is speaking</> : mode === "thinking" ? "Checking…" : ""}
            </p>
            <p className="min-h-16 max-w-[22ch] text-center font-display text-[30px] leading-snug font-medium text-balance">{caption}</p>
            <p className="min-h-8 text-center text-lg text-muted-foreground" aria-live="polite">
              {heard && <>Heard: “{heard}”</>}
            </p>

            <button
              onClick={endCall}
              className="mt-auto flex min-h-20 w-full items-center justify-center gap-3 rounded-full bg-danger font-display text-3xl font-semibold text-white transition hover:bg-danger/90 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-haldi dark:text-neel-deep"
            >
              <PhoneOff className="size-8" aria-hidden /> End
            </button>

            {demoMode && (
              <details open className="w-full rounded-2xl border bg-card p-4 text-base">
                <summary className="cursor-pointer font-display text-lg font-semibold">Demo controls</summary>
                <p className="mt-1 text-sm text-muted-foreground">{awaiting ? "Pick what the patient says." : "Wait for Vaakya to finish speaking."}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {DEMO_BUTTONS.map((b) => (
                    <button
                      key={b.id}
                      onClick={() => onDemo(b.id)}
                      disabled={!awaiting}
                      className={cn(
                        "min-h-12 rounded-xl border bg-background px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-accent disabled:opacity-40",
                        b.tone === "danger" && "border-danger/50 text-danger",
                        b.tone === "warn" && "border-haldi/60 text-haldi-ink",
                      )}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
