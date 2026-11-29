import { handle, ok, parse, readJson, requireTherapist } from "@/lib/api";
import { prisma } from "@/lib/db";
import { PatientInput } from "@/lib/validation";

export const GET = handle(async () => {
  const t = await requireTherapist();
  const patients = await prisma.patient.findMany({ where: { therapistId: t.id }, orderBy: { name: "asc" } });
  return ok({ patients });
});

export const POST = handle(async (req: Request) => {
  const t = await requireTherapist();
  const input = parse(PatientInput, await readJson(req));
  const patient = await prisma.patient.create({
    data: {
      ...input,
      therapistId: t.id,
      knownLanguages: JSON.stringify(input.knownLanguages),
      plan: { create: { itemIds: "[]" } },
    },
  });
  return ok({ patient }, { status: 201 });
});
