import { handle, ok, parse, readJson, requireSession } from "@/lib/api";
import { prisma } from "@/lib/db";
import { AttemptInput } from "@/lib/validation";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/sessions/[id]/attempts">) => {
  const { session } = await requireSession((await ctx.params).id);
  const a = parse(AttemptInput, await readJson(req));
  const attempt = await prisma.attempt.create({
    data: {
      sessionId: session.id,
      itemId: a.itemId,
      exerciseType: a.exerciseType,
      hintLevelReached: a.hintLevelReached,
      finalScore: a.finalScore,
      turns: {
        // `reason` is engine-side detail with no column; drop it.
        create: a.turns.map((t) => {
          const { reason, ...row } = t;
          void reason;
          return row;
        }),
      },
    },
  });
  return ok({ attemptId: attempt.id }, { status: 201 });
});
