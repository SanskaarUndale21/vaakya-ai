import { z } from "zod";
import { handle, ok, parse, requireTherapist } from "@/lib/api";
import { prisma } from "@/lib/db";
import { toCatalogItem } from "@/lib/server/items";

const Query = z.object({
  category: z.string().max(40).optional(),
  difficulty: z.coerce.number().int().min(1).max(3).optional(),
  type: z.string().max(20).optional(),
});

export const GET = handle(async (req: Request) => {
  await requireTherapist();
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const q = parse(Query, Object.fromEntries(Object.entries(sp).filter(([, v]) => v !== "")));
  const rows = await prisma.item.findMany({
    where: { category: q.category, difficulty: q.difficulty, type: q.type },
    orderBy: [{ type: "asc" }, { difficulty: "asc" }, { id: "asc" }],
  });
  return ok({ items: rows.map(toCatalogItem) });
});
