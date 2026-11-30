import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { currentPatient, currentTherapist } from "./auth";
import { prisma } from "./db";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const ok = <T>(data: T, init?: ResponseInit) => NextResponse.json(data, init);

/** Wrap a handler so thrown ApiErrors become structured JSON errors. */
export function handle<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof ApiError) {
        return NextResponse.json({ error: { code: e.code, message: e.message, details: e.details } }, { status: e.status });
      }
      console.error("API error:", e instanceof Error ? e.message : "unknown");
      return NextResponse.json({ error: { code: "internal", message: "Something went wrong" } }, { status: 500 });
    }
  };
}

export function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) throw new ApiError(400, "invalid_input", "Invalid input", r.error.issues);
  return r.data;
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError(400, "invalid_json", "Body must be JSON");
  }
}

export async function requireTherapist() {
  const t = await currentTherapist();
  if (!t) throw new ApiError(401, "unauthorized", "Please log in");
  return t;
}

/** Load a patient only if it belongs to the logged-in therapist. */
export async function requirePatient(patientId: string) {
  const t = await requireTherapist();
  const patient = await prisma.patient.findFirst({ where: { id: patientId, therapistId: t.id } });
  if (!patient) throw new ApiError(404, "not_found", "Patient not found");
  return { therapist: t, patient };
}

/** Call-flow access: the owning therapist, or the logged-in patient for their own record only. */
export async function requireCallAccess(patientId: string) {
  const t = await currentTherapist();
  if (t) {
    const patient = await prisma.patient.findFirst({ where: { id: patientId, therapistId: t.id } });
    if (!patient) throw new ApiError(404, "not_found", "Patient not found");
    return { patient };
  }
  const p = await currentPatient();
  if (!p) throw new ApiError(401, "unauthorized", "Please log in");
  if (p.id !== patientId) throw new ApiError(403, "forbidden", "Not your practice");
  return { patient: p };
}

/** Session-level call routes (turn, attempts, flags, end, events). */
export async function requireCallSession(sessionId: string) {
  const session = await prisma.session.findUnique({ where: { id: sessionId }, include: { patient: true } });
  if (!session) throw new ApiError(404, "not_found", "Session not found");
  await requireCallAccess(session.patientId);
  return { session };
}

export async function requireSession(sessionId: string) {
  const t = await requireTherapist();
  const session = await prisma.session.findFirst({
    where: { id: sessionId, patient: { therapistId: t.id } },
    include: { patient: true },
  });
  if (!session) throw new ApiError(404, "not_found", "Session not found");
  return { therapist: t, session };
}
