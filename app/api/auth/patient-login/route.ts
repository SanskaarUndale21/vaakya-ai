import bcrypt from "bcryptjs";
import { z } from "zod";
import { ApiError, handle, ok, parse, readJson } from "@/lib/api";
import { setPatientCookie } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toE164India } from "@/lib/session/phone-call";

const Body = z.object({ phone: z.string().min(6).max(30), pin: z.string().regex(/^\d{4,6}$/) });

/** Patient app login: the caregiver's phone number plus the PIN the therapist set. */
export const POST = handle(async (req: Request) => {
  const { phone, pin } = parse(Body, await readJson(req));
  const e164 = toE164India(phone);
  const bad = new ApiError(401, "bad_credentials", "Phone number or PIN is not right");
  if (!e164) throw bad;
  const candidates = await prisma.patient.findMany({ where: { pinHash: { not: null } } });
  for (const p of candidates) {
    if (toE164India(p.caregiverPhone) === e164 && (await bcrypt.compare(pin, p.pinHash!))) {
      await setPatientCookie(p.id);
      return ok({ ok: true, name: p.name, patientId: p.id });
    }
  }
  throw bad;
});
