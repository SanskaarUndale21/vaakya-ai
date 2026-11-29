import { z } from "zod";
import { ApiError, handle, ok, parse, readJson, requireTherapist } from "@/lib/api";
import { prisma } from "@/lib/db";

const Body = z.object({ resolved: z.boolean() });

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/flags/[id]">) => {
  const t = await requireTherapist();
  const { id } = await ctx.params;
  const found = await prisma.flag.findFirst({ where: { id, patient: { therapistId: t.id } } });
  if (!found) throw new ApiError(404, "not_found", "Flag not found");
  const { resolved } = parse(Body, await readJson(req));
  const flag = await prisma.flag.update({ where: { id }, data: { resolved } });
  return ok({ flag });
});
