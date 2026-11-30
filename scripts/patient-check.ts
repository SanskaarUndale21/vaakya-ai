/**
 * Patient app check against a running server: phone + PIN login, home page with the
 * practice line, own session allowed, another patient's blocked, therapist pages redirected.
 * Usage: BASE_URL=http://localhost:3000 pnpm tsx scripts/patient-check.ts
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let failures = 0;
const check = (name: string, cond: boolean, detail = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond || !detail ? "" : `  (${detail})`}`);
  if (!cond) failures++;
};
const json = { "Content-Type": "application/json" };

async function main() {
  const bad = await fetch(`${BASE}/api/auth/patient-login`, { method: "POST", headers: json, body: JSON.stringify({ phone: "98450 12345", pin: "9999" }) });
  check("wrong PIN refused", bad.status === 401, String(bad.status));

  const res = await fetch(`${BASE}/api/auth/patient-login`, { method: "POST", headers: json, body: JSON.stringify({ phone: "98450 12345", pin: "1234" }) });
  const body = await res.json();
  check("patient login with phone + PIN", res.ok && body.name === "Ramesh Patil", JSON.stringify(body));
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).find((c) => c.startsWith("vaakya_patient=")) ?? "";
  const h = { cookie };

  const home = await fetch(`${BASE}/patient`, { headers: h, redirect: "manual" }).then((r) => r.text());
  check("patient home shows practice line", home.includes("tel:+918064270577") && home.includes("Start today"));

  const own = await fetch(`${BASE}/api/sessions`, { method: "POST", headers: { ...h, ...json }, body: JSON.stringify({ patientId: body.patientId }) });
  const s = await own.json();
  check("patient can start own practice", own.status === 201 && !!s.sessionId, String(own.status));
  if (s.sessionId) {
    await fetch(`${BASE}/api/sessions/${s.sessionId}/end`, { method: "POST", headers: { ...h, ...json }, body: JSON.stringify({ status: "ended_early", endReason: "patient_stop", activeSeconds: 5 }) });
  }

  const others = await fetch(`${BASE}/api/sessions`, { method: "POST", headers: { ...h, ...json }, body: JSON.stringify({ patientId: "someone-else" }) });
  check("other patient's practice blocked", others.status === 403, String(others.status));

  const dash = await fetch(`${BASE}/dashboard`, { headers: h, redirect: "manual" });
  check("dashboard redirects patient to /patient", dash.status >= 300 && dash.status < 400 && (dash.headers.get("location") ?? "").includes("/patient"), `${dash.status} ${dash.headers.get("location")}`);

  const list = await fetch(`${BASE}/api/patients`, { headers: h });
  check("therapist API refuses patient", list.status === 401, String(list.status));

  console.log(failures ? `\n${failures} check(s) failed` : "\nAll patient checks passed");
  process.exit(failures ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
