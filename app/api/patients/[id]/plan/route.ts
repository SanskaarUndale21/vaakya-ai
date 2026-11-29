import { handle, ok, parse, readJson, requirePatient } from "@/lib/api";
import { prisma } from "@/lib/db";
import { PlanInput } from "@/lib/validation";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/patients/[id]/plan">) => {
  const { patient } = await requirePatient((await ctx.params).id);
  const plan = await prisma.plan.upsert({ where: { patientId: patient.id }, update: {}, create: { patientId: patient.id, itemIds: "[]" } });
  return ok({ plan: { ...plan, itemIds: JSON.parse(plan.itemIds) as string[] } });
});

export const PUT = handle(async (req: Request, ctx: RouteContext<"/api/patients/[id]/plan">) => {
  const { patient } = await requirePatient((await ctx.params).id);
  const input = parse(PlanInput, await readJson(req));
  const data = { ...input, itemIds: JSON.stringify(input.itemIds) };
  const plan = await prisma.plan.upsert({ where: { patientId: patient.id }, update: data, create: { ...data, patientId: patient.id } });
  return ok({ plan });
});
