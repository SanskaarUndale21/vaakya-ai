import { handle, ok, requireSession } from "@/lib/api";
import { prisma } from "@/lib/db";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/sessions/[id]">) => {
  const { session } = await requireSession((await ctx.params).id);
  const full = await prisma.session.findUnique({
    where: { id: session.id },
    include: {
      attempts: { orderBy: { createdAt: "asc" }, include: { turns: { orderBy: { createdAt: "asc" } } } },
      flags: true,
    },
  });
  return ok({ session: full });
});
