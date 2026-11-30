import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { prisma } from "./db";

export const SESSION_COOKIE = "vaakya_session";
const MAX_AGE_SEC = 60 * 60 * 12;

function secret() {
  return process.env.SESSION_SECRET || "vaakya-dev-secret-change-me";
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/** HMAC for webhook tokens (phone-call results), same secret as sessions. */
export function signValue(purpose: string, value: string) {
  return sign(`${purpose}:${value}`);
}

export function verifyValue(purpose: string, value: string, sig: string | null | undefined) {
  if (!sig) return false;
  const a = Buffer.from(sig);
  const b = Buffer.from(signValue(purpose, value));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Cookie value: therapistId.expiry.signature. Simple and stateless, enough for a seeded demo login. */
export function makeSessionToken(therapistId: string) {
  const payload = `${therapistId}.${Math.floor(Date.now() / 1000) + MAX_AGE_SEC}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  const expected = sign(`${id}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  return id;
}

export async function setSessionCookie(therapistId: string) {
  const jar = await cookies();
  if (jar.get(PATIENT_COOKIE)) jar.delete(PATIENT_COOKIE); // one role per browser
  jar.set(SESSION_COOKIE, makeSessionToken(therapistId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(PATIENT_COOKIE);
}

/**
 * Patient app login: a separate cookie and a separate signing purpose, so a
 * patient token can never pass as a therapist token (or the other way round).
 */
export const PATIENT_COOKIE = "vaakya_patient";

export function makePatientToken(patientId: string, now = Date.now()) {
  const payload = `${patientId}.${Math.floor(now / 1000) + MAX_AGE_SEC}`;
  return `${payload}.${signValue("patient", payload)}`;
}

export function verifyPatientToken(token: string | undefined, now = Date.now()): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  if (!verifyValue("patient", `${id}.${exp}`, sig)) return null;
  if (Number(exp) < now / 1000) return null;
  return id;
}

export async function setPatientCookie(patientId: string) {
  const jar = await cookies();
  if (jar.get(SESSION_COOKIE)) jar.delete(SESSION_COOKIE); // one role per browser
  jar.set(PATIENT_COOKIE, makePatientToken(patientId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
}

/** The logged-in patient (patient app), or null. */
export async function currentPatient() {
  const id = verifyPatientToken((await cookies()).get(PATIENT_COOKIE)?.value);
  if (!id) return null;
  return prisma.patient.findUnique({ where: { id } });
}

/** Browser: signed cookie. Phone app: the same signed token as `Authorization: Bearer <token>`. */
export async function currentTherapist() {
  const auth = (await headers()).get("authorization");
  const bearer = auth?.startsWith("Bearer ") ? auth.slice(7) : undefined;
  const id = verifySessionToken(bearer ?? (await cookies()).get(SESSION_COOKIE)?.value);
  if (!id) return null;
  return prisma.therapist.findUnique({ where: { id }, select: { id: true, name: true, email: true } });
}
