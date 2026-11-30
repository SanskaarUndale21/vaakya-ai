import { handle, ok, parse, readJson, requireCallSession } from "@/lib/api";
import { saveAttempt } from "@/lib/server/persist";
import { AttemptInput } from "@/lib/validation";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/sessions/[id]/attempts">) => {
  const { session } = await requireCallSession((await ctx.params).id);
  const a = parse(AttemptInput, await readJson(req));
  const attempt = await saveAttempt(session.id, a);
  return ok({ attemptId: attempt.id }, { status: 201 });
});
