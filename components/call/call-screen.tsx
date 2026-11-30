"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Mic, MicOff, PhoneOff, Phone, AlertTriangle } from "lucide-react";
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
}: {
  patient: PatientProps;
  demoMode: boolean;
  sttProvider: string;
  notices: string[];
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
      <main className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-red-700 p-6 text-center text-white" role="alertdialog" aria-labelledby="rf-title">
        <AlertTriangle className="size-24" aria-hidden />
        <h1 id="rf-title" className="text-5xl font-bold">Call 108</h1>
        <p className="max-w-md text-[28px] leading-snug">Practice has stopped. If {firstName} is not well, call an ambulance now.</p>
        <a href="tel:108" className="flex min-h-24 w-full max-w-md items-center justify-center gap-4 rounded-2xl bg-white text-4xl font-bold text-red-700 focus-visible:outline-4 focus-visible:outline-yellow-300">
          <Phone className="size-10" aria-hidden /> Call 108
        </a>
        {patient.caregiverPhone && (
          <a href={`tel:${patient.caregiverPhone.replace(/\s/g, "")}`} className="text-[28px] underline underline-offset-4">
            {patient.caregiverName ?? "Caregiver"}: {patient.caregiverPhone}
          </a>
        )}
        <Link href="/dashboard" className="text-lg underline opacity-80">Back to dashboard</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-6 text-[28px]">
      <header className="flex items-center justify-between text-base text-muted-foreground">
        <Link href="/dashboard" className="underline-offset-4 hover:underline">← Dashboard</Link>
        <span>{demoMode ? "Demo mode" : "Live microphone"}</span>
      </header>

      {notice && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-base text-amber-900">
          {notice}
        </p>
      )}

      {screen === "pre" || screen === "starting" ? (
        <section className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
          <div>
            <p className="text-xl text-muted-foreground">Today&apos;s practice for</p>
            <h1 className="mt-2 text-5xl font-semibold">{patient.name}</h1>
          </div>
          <button
            onClick={start}
            disabled={screen === "starting"}
            className="flex min-h-24 w-full items-center justify-center gap-4 rounded-3xl bg-emerald-600 text-4xl font-semibold text-white shadow-lg transition hover:bg-emerald-700 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-emerald-800 disabled:opacity-60"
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
          <MicOff className="size-20 text-red-600" aria-hidden />
          <h1 className="text-4xl font-semibold">Microphone is blocked</h1>
          <p className="text-xl leading-relaxed">Tap the lock icon next to the web address, allow the microphone, then reload this page.</p>
          <button onClick={() => location.reload()} className="min-h-20 w-full rounded-2xl bg-primary text-3xl text-primary-foreground">Reload</button>
          <button onClick={() => { setDemoMode(true); setScreen("pre"); }} className="min-h-20 w-full rounded-2xl border-2 border-primary text-2xl text-primary">
            Use demo controls instead
          </button>
        </section>
      ) : screen === "error" ? (
        <section className="flex flex-1 flex-col items-center justify-center gap-6 text-center" role="alert">
          <h1 className="text-4xl font-semibold">Could not start the call</h1>
          <p className="text-xl">Please check the internet connection and try again.</p>
          <button onClick={() => setScreen("pre")} className="min-h-20 w-full rounded-2xl bg-primary text-3xl text-primary-foreground">Try again</button>
        </section>
      ) : screen === "done" ? (
        <section className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
          <div className="text-8xl" aria-hidden>🌼</div>
          <h1 className="text-5xl font-semibold">Well done!</h1>
          <p className="text-[28px]">Practice saved. {correct} {correct === 1 ? "word" : "words"} named correctly.</p>
          <Link href="/dashboard" className="flex min-h-24 w-full items-center justify-center rounded-3xl bg-primary text-4xl font-semibold text-primary-foreground">
            Close
          </Link>
        </section>
      ) : (
        <section className="flex flex-1 flex-col items-center gap-6">
          <div className="flex flex-wrap justify-center gap-2" aria-label={`Item ${progress.index + 1} of ${progress.total}`}>
            {Array.from({ length: progress.total }).map((_, i) => (
              <span key={i} className={cn("size-3 rounded-full", i < progress.index ? "bg-primary" : i === progress.index && item ? "bg-amber-500" : "bg-muted-foreground/25")} />
            ))}
          </div>
          <p className="text-lg text-muted-foreground">{item ? `Item ${progress.index + 1} of ${progress.total}` : "Hello"}</p>

          <div className="relative flex size-64 items-center justify-center">
            <span
              aria-hidden
              className={cn(
                "absolute inset-0 rounded-full border-8 transition-colors",
                mode === "speaking" && "animate-pulse border-primary/70",
                mode === "listening" && "border-emerald-500",
                mode === "thinking" && "animate-pulse border-amber-400",
                mode === "idle" && "border-muted",
              )}
            />
            <span className="text-[150px] leading-none" role="img" aria-label={item?.label ?? "Vaakya"}>
              {item?.emoji ?? "🙏"}
            </span>
          </div>

          <p className="flex items-center gap-2 text-xl font-medium" aria-live="polite">
            {mode === "listening" ? <><Mic className="size-6 text-emerald-600" aria-hidden /> Listening…</> : mode === "speaking" ? "Vaakya is speaking" : mode === "thinking" ? "Checking…" : ""}
          </p>
          <p className="min-h-16 text-center text-2xl leading-snug">{caption}</p>
          <p className="min-h-8 text-center text-lg text-muted-foreground" aria-live="polite">
            {heard && <>Heard: “{heard}”</>}
          </p>

          <button
            onClick={endCall}
            className="flex min-h-20 w-full items-center justify-center gap-3 rounded-3xl bg-red-600 text-3xl font-semibold text-white hover:bg-red-700 focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-red-800"
          >
            <PhoneOff className="size-8" aria-hidden /> End
          </button>

          {demoMode && (
            <details open className="w-full rounded-2xl border bg-card p-4 text-base">
              <summary className="cursor-pointer font-semibold">Demo controls</summary>
              <p className="mt-1 text-sm text-muted-foreground">{awaiting ? "Pick what the patient says." : "Wait for Vaakya to finish speaking."}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {DEMO_BUTTONS.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => onDemo(b.id)}
                    disabled={!awaiting}
                    className={cn(
                      "min-h-12 rounded-xl border px-3 py-2 text-left text-sm font-medium transition hover:bg-accent disabled:opacity-40",
                      b.tone === "danger" && "border-red-300 text-red-700",
                      b.tone === "warn" && "border-amber-300 text-amber-800",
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
    </main>
  );
}
