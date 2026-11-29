import { ApiError, handle, ok, parse, readJson, requireTherapist } from "@/lib/api";
import { prisma } from "@/lib/db";
import { OverrideInput } from "@/lib/validation";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]">) => {
  const t = await requireTherapist();
  const { id } = await ctx.params;
  const found = await prisma.attempt.findFirst({ where: { id, session: { patient: { therapistId: t.id } } } });
  if (!found) throw new ApiError(404, "not_found", "Attempt not found");
  const input = parse(OverrideInput, await readJson(req));
  const attempt = await prisma.attempt.update({ where: { id }, data: input });
  return ok({ attempt });
});
