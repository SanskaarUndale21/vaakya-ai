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
  (await cookies()).set(SESSION_COOKIE, makeSessionToken(therapistId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Browser: signed cookie. Phone app: the same signed token as `Authorization: Bearer <token>`. */
export async function currentTherapist() {
  const auth = (await headers()).get("authorization");
  const bearer = auth?.startsWith("Bearer ") ? auth.slice(7) : undefined;
  const id = verifySessionToken(bearer ?? (await cookies()).get(SESSION_COOKIE)?.value);
  if (!id) return null;
  return prisma.therapist.findUnique({ where: { id }, select: { id: true, name: true, email: true } });
}
