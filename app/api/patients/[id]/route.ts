import { unlink } from "node:fs/promises";
import path from "node:path";
import { handle, ok, parse, readJson, requirePatient } from "@/lib/api";
import { AUDIO_DIR } from "@/lib/adapters/config";
import { prisma } from "@/lib/db";
import { PatientInput } from "@/lib/validation";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/patients/[id]">) => {
  const { patient } = await requirePatient((await ctx.params).id);
  const plan = await prisma.plan.findUnique({ where: { patientId: patient.id } });
  return ok({ patient, plan });
});

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/patients/[id]">) => {
  const { patient } = await requirePatient((await ctx.params).id);
  const input = parse(PatientInput, await readJson(req));
  const updated = await prisma.patient.update({
    where: { id: patient.id },
    data: { ...input, knownLanguages: JSON.stringify(input.knownLanguages) },
  });
  return ok({ patient: updated });
});

/** "Delete all patient data": DB rows (cascade) and every stored recording. */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/patients/[id]">) => {
  const { patient } = await requirePatient((await ctx.params).id);
  const turns = await prisma.turn.findMany({
    where: { attempt: { session: { patientId: patient.id } }, audioPath: { not: null } },
    select: { audioPath: true },
  });
  for (const t of turns) {
    if (!t.audioPath) continue;
    await unlink(path.join(AUDIO_DIR, path.basename(t.audioPath))).catch(() => undefined);
  }
  await prisma.patient.delete({ where: { id: patient.id } });
  return ok({ ok: true, deletedRecordings: turns.length });
});
