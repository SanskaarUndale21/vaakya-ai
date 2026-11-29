import { handle, ok, parse, readJson, requireSession } from "@/lib/api";
import { prisma } from "@/lib/db";
import { FlagInput } from "@/lib/validation";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/sessions/[id]/flags">) => {
  const { session } = await requireSession((await ctx.params).id);
  const f = parse(FlagInput, await readJson(req));
  const flag = await prisma.flag.create({ data: { ...f, patientId: session.patientId, sessionId: session.id } });
  // Mark the session straight away: if the browser dies before /end, the red flag must still stick.
  if (f.type === "red_flag") {
    await prisma.session.update({ where: { id: session.id }, data: { status: "red_flag", endReason: "red_flag" } });
  }
  return ok({ flagId: flag.id }, { status: 201 });
});
