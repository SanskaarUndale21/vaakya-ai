import { handle, ok, parse, readJson, requireSession } from "@/lib/api";
import { endSession } from "@/lib/server/persist";
import { EndInput } from "@/lib/validation";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/sessions/[id]/end">) => {
  const { session } = await requireSession((await ctx.params).id);
  const e = parse(EndInput, await readJson(req));
  await endSession(session.id, session.patientId, e);
  return ok({ ok: true });
});
