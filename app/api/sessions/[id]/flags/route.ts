import { handle, ok, parse, readJson, requireCallSession } from "@/lib/api";
import { saveFlag } from "@/lib/server/persist";
import { FlagInput } from "@/lib/validation";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/sessions/[id]/flags">) => {
  const { session } = await requireCallSession((await ctx.params).id);
  const f = parse(FlagInput, await readJson(req));
  const flag = await saveFlag(session.id, session.patientId, f);
  return ok({ flagId: flag.id }, { status: 201 });
});
