/**
 * End-to-end check of the demo flow against a running server (default http://localhost:3000).
 * Drives the real session engine exactly like the call screen does: demo
 * button -> /turn -> engine step -> save attempts / flags / end.
 * Usage: BASE_URL=http://localhost:3100 pnpm tsx scripts/demo-e2e.ts
 */
import { demoUtterance, type DemoAction } from "../lib/session/demo";
import { createEngine, step, type Action, type EngineContext, type EngineEvent, type EngineState } from "../lib/session/engine";
import type { CatalogItem, Lang } from "../lib/types";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let cookie = "";

async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(BASE + path, { ...init, headers: { ...(init.headers ?? {}), cookie }, redirect: "manual" });
  const set = res.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path} -> ${res.status} ${await res.text()}`);
  return res.json();
}
const post = (path: string, body: unknown) =>
  api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

type Run = { sessionId: string; state: EngineState; spoken: string[]; awaiting: boolean; lang: Lang; firstName: string; status?: string };

async function exec(run: Run, actions: Action[]) {
  for (const a of actions) {
    if (a.type === "speak") run.spoken.push(a.text);
    if (a.type === "listen") run.awaiting = true;
    if (a.type === "save_attempt") await post(`/api/sessions/${run.sessionId}/attempts`, a.attempt);
    if (a.type === "raise_flag") await post(`/api/sessions/${run.sessionId}/flags`, a.flag);
    if (a.type === "end_session") {
      run.status = a.status;
      await post(`/api/sessions/${run.sessionId}/end`, { status: a.status, endReason: a.endReason, activeSeconds: a.activeSeconds });
    }
  }
}

async function dispatch(run: Run, ev: EngineEvent) {
  run.awaiting = false;
  const out = step(run.state, { ...ev, now: Date.now() } as EngineEvent);
  run.state = out.state;
  await exec(run, out.actions);
}

async function start(patientId: string): Promise<Run> {
  const r = await post("/api/sessions", { patientId });
  const ctx = r.ctx as EngineContext;
  const run: Run = { sessionId: r.sessionId, state: createEngine(ctx, r.items as CatalogItem[]), spoken: [], awaiting: false, lang: ctx.lang, firstName: ctx.firstName };
  await dispatch(run, { type: "START" });
  return run;
}

async function press(run: Run, action: DemoAction) {
  if (!run.awaiting) throw new Error(`not listening (phase ${run.state.phase})`);
  const s = run.state;
  const item = s.phase === "WARMUP" || s.phase === "EXERCISE" ? s.items[s.index] : undefined;
  const utt = demoUtterance(action, item, run.lang, run.firstName);
  if (utt.kind === "silence") return dispatch(run, { type: "SILENCE_TIMEOUT" });
  if (!item) return dispatch(run, { type: "SPEECH_RESULT", transcript: utt.transcript, confidence: utt.confidence });
  const fd = new FormData();
  fd.append("itemId", item.id);
  fd.append("hintLevel", String(s.item.hintLevel));
  fd.append("mockTranscript", utt.transcript);
  fd.append("mockConfidence", String(utt.confidence));
  const t = await api(`/api/sessions/${run.sessionId}/turn`, { method: "POST", body: fd });
  await dispatch(run, { type: "SPEECH_RESULT", transcript: t.transcript, confidence: t.confidence, intent: t.intent, match: t.match ?? undefined });
}

let failures = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond || !detail ? "" : `  (${detail})`}`);
  if (!cond) failures++;
}

async function main() {
  await post("/api/auth/login", { email: "demo@vaakya.ai", password: "vaakya123" });
  const { patients } = await api("/api/patients");
  const ramesh = patients.find((p: { name: string }) => p.name.startsWith("Ramesh"));
  const kamala = patients.find((p: { name: string }) => p.name.startsWith("Kamala"));
  check("3 seeded patients", patients.length === 3, String(patients.length));

  // Full session, Hindi answers from a Kannada-preferred patient (acceptance 3 + 4).
  let run = await start(ramesh.id);
  check("greeting in Kannada", run.spoken[0]?.startsWith("Namaskara Ramesh avare"), run.spoken[0]);
  await press(run, "yes");
  let guard = 0;
  while (run.state.phase !== "ENDED" && guard++ < 60) await press(run, "correct_hi");
  check("full session completed", run.status === "completed", run.status);
  const full = (await api(`/api/sessions/${run.sessionId}`)).session;
  const naming = full.attempts.filter((a: { exerciseType: string }) => a.exerciseType === "naming");
  check("Hindi answers count as correct for Ramesh", naming.length > 0 && naming.every((a: { finalScore: string }) => a.finalScore === "correct"), naming.map((a: { finalScore: string }) => a.finalScore).join(","));
  check("turns saved with transcripts", full.attempts.every((a: { turns: unknown[] }) => a.turns.length > 0));
  const firstNaming = naming[0];

  // Hints in order (acceptance 5) and needs_review (6), medical (7), tired (9).
  run = await start(kamala.id);
  await press(run, "yes");
  while (run.state.phase === "WARMUP") await press(run, "correct_hi");
  const before = run.spoken.length;
  await press(run, "partial");
  await press(run, "partial");
  await press(run, "partial");
  const hintLines = run.spoken.slice(before);
  const iCue = hintLines.findIndex((l) => l.startsWith("Kareeb hai"));
  const iPhon = hintLines.findIndex((l) => l.includes("se shuru hota hai"));
  const iModel = hintLines.findIndex((l) => l.includes("Mere saath boliye"));
  check("partial -> hint 1, hint 2, model in order", iCue >= 0 && iCue < iPhon && iPhon < iModel, hintLines.join(" | "));
  await press(run, "correct_hi"); // repeat after model, then next item
  await press(run, "unclear");
  await press(run, "unclear");
  await press(run, "medical");
  check("medical question deflected", run.spoken.some((l) => l.includes("doctor se poochiye")));
  check("exercise continues after medical question", run.awaiting && run.state.phase === "EXERCISE");
  await press(run, "tired");
  check("fatigue question asked", run.state.phase === "FATIGUE_CHECK");
  await press(run, "yes");
  check("tired + yes ends politely", run.status === "ended_early" && run.state.endReason === "patient_tired", `${run.status} ${run.state.endReason}`);
  const k = (await api(`/api/sessions/${run.sessionId}`)).session;
  check("needs_review attempt stored", k.attempts.some((a: { finalScore: string }) => a.finalScore === "needs_review"));
  check("modelled attempt counted as partial", k.attempts.some((a: { hintLevelReached: number; finalScore: string }) => a.hintLevelReached === 3 && a.finalScore === "partial"));
  check("medical flag stored", k.flags.some((f: { type: string }) => f.type === "medical_question"));

  // Emergency (acceptance 8).
  run = await start(kamala.id);
  await press(run, "yes");
  await press(run, "emergency");
  check("emergency -> red flag status", run.status === "red_flag", run.status);
  check("108 line spoken", run.spoken.some((l) => l.includes("108")));
  const dash = await fetch(`${BASE}/dashboard`, { headers: { cookie } }).then((r) => r.text());
  check("dashboard shows red banner", /Safety alert for (<!-- -->)?Kamala Devi/.test(dash));

  // Override (acceptance 10).
  await api(`/api/attempts/${firstNaming.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ therapistScore: "incorrect", therapistComment: "e2e check" }) });
  const after = (await api(`/api/sessions/${full.id}`)).session.attempts.find((a: { id: string }) => a.id === firstNaming.id);
  check("override saved", after.therapistScore === "incorrect");

  await phoneFlow(ramesh.id);

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
  process.exit(failures ? 1 : 0);
}

/** The phone app path: bearer token, server-run engine via /events. */
async function phoneFlow(patientId: string) {
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "demo@vaakya.ai", password: "vaakya123" }),
  }).then((r) => r.json());
  const auth = { Authorization: `Bearer ${login.token}`, "Content-Type": "application/json" };
  const call = async (path: string, body: unknown) => {
    const res = await fetch(BASE + path, { method: "POST", headers: auth, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`${path} -> ${res.status} ${await res.text()}`);
    return res.json();
  };
  const s = await call("/api/sessions", { patientId, serverEngine: true });
  const ev = (body: unknown) => call(`/api/sessions/${s.sessionId}/events`, body);
  type Out = { actions: { type: string; text?: string; status?: string }[]; phase: string };
  let out: Out = await ev({ type: "START" });
  check("phone: bearer login + greeting", out.actions.some((a) => a.type === "speak" && a.text?.startsWith("Namaskara")));
  out = await ev({ type: "DEMO", demoAction: "yes" });
  check("phone: item shown after consent", out.actions.some((a) => a.type === "show_item"));
  while (out.phase === "WARMUP") out = await ev({ type: "DEMO", demoAction: "correct_hi" });
  out = await ev({ type: "DEMO", demoAction: "correct_hi" });
  check("phone: correct answer praised", out.actions.some((a) => a.type === "speak" && /Chennagide|Bahala/.test(a.text ?? "")), JSON.stringify(out.actions[0]));
  out = await ev({ type: "DEMO", demoAction: "emergency" });
  check("phone: emergency -> red flag", out.actions.some((a) => a.type === "show_red_flag") && out.actions.some((a) => a.status === "red_flag"));
  const saved = (await api(`/api/sessions/${s.sessionId}`)).session;
  check("phone: attempts and red flag persisted by server", saved.status === "red_flag" && saved.attempts.length >= 3 && saved.flags.some((f: { type: string }) => f.type === "red_flag"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
