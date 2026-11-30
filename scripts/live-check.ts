/**
 * Live check of the Sarvam path against a running server started WITH SARVAM_API_KEY.
 * Small and capped (about 8 paid calls): greeting voice, 3 spoken answers
 * (Sarvam voice -> real /turn upload -> Sarvam speech-to-text -> matcher), 1 judge call.
 * Usage: BASE_URL=http://localhost:3000 pnpm tsx scripts/live-check.ts
 */
import type { CatalogItem, NamingContent } from "../lib/types";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let cookie = "";
let failures = 0;

async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(BASE + path, { ...init, headers: { ...(init.headers ?? {}), cookie }, redirect: "manual" });
  const set = res.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path} -> ${res.status} ${await res.text()}`);
  return res;
}
const postJson = (path: string, body: unknown) =>
  api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!cond) failures++;
}

async function turn(sessionId: string, itemId: string, extra: Record<string, string | Blob>) {
  const fd = new FormData();
  fd.append("itemId", itemId);
  fd.append("hintLevel", "0");
  for (const [k, v] of Object.entries(extra)) fd.append(k, v as string);
  return (await api(`/api/sessions/${sessionId}/turn`, { method: "POST", body: fd })).json();
}

async function main() {
  await postJson("/api/auth/login", { email: "demo@vaakya.ai", password: "vaakya123" });
  const { patients } = await (await api("/api/patients")).json();
  const ramesh = patients.find((p: { name: string }) => p.name.startsWith("Ramesh"));

  const greet = await postJson("/api/tts", { text: "Namaskara Ramesh avare", lang: "kn" });
  const greetType = greet.headers.get("content-type") ?? "";
  const greetBytes = (await greet.arrayBuffer()).byteLength;
  check("Sarvam voice: Kannada greeting is real audio", greetType.startsWith("audio/") && greetBytes > 5000, `${greetType} ${greetBytes} bytes`);

  const s = await (await postJson("/api/sessions", { patientId: ramesh.id })).json();
  const naming = (s.items as CatalogItem[]).filter((i) => i.type === "naming").slice(0, 3);

  let heard = 0;
  for (const item of naming) {
    const word = (item.content as NamingContent).accepted.hi?.[0] ?? item.englishName;
    const audio = await postJson("/api/tts", { text: `यह ${word} है`, lang: "hi" });
    const blob = new Blob([await audio.arrayBuffer()], { type: "audio/mpeg" });
    const t = await turn(s.sessionId, item.id, { audio: new File([blob], "turn.mp3", { type: "audio/mpeg" }) });
    const ok = !t.sttError && typeof t.transcript === "string" && t.transcript.length > 0;
    if (ok) heard++;
    console.log(`      ${item.englishName}: said "यह ${word} है" -> heard "${t.transcript}" -> ${t.match?.verdict} (${t.match?.judgedBy})`);
  }
  check("Sarvam speech-to-text: every uploaded answer transcribed", heard === naming.length, `${heard}/${naming.length}`);

  // A description instead of the name: rules cannot decide, so the Sarvam judge scores it.
  const j = await turn(s.sessionId, naming[0].id, { mockTranscript: "isko hum roz ghar mein use karte hain", mockConfidence: "0.9" });
  check("Sarvam judge answered an undecided answer", j.match?.judgedBy === "llm", `intent ${j.intent}, ${j.match?.verdict} by ${j.match?.judgedBy}: ${j.match?.reason}`);

  await postJson(`/api/sessions/${s.sessionId}/end`, { status: "ended_early", endReason: "patient_stop", activeSeconds: 30 });
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll live checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
