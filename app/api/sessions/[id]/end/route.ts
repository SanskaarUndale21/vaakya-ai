import { handle, ok, parse, readJson, requireSession } from "@/lib/api";
import { prisma } from "@/lib/db";
import { EndInput } from "@/lib/validation";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/sessions/[id]/end">) => {
  const { session } = await requireSession((await ctx.params).id);
  const e = parse(EndInput, await readJson(req));
  // A red flag is never downgraded by a later end call.
  const status = session.status === "red_flag" ? "red_flag" : e.status;
  await prisma.session.update({
    where: { id: session.id },
    data: { status, endReason: e.endReason, activeSeconds: e.activeSeconds, endedAt: new Date() },
  });
  return ok({ ok: true });
});
