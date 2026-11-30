import { z } from "zod";
import { ApiError, handle, ok, parse, requireCallSession } from "@/lib/api";
import { prisma } from "@/lib/db";
import { toCatalogItem } from "@/lib/server/items";
import { runTurn } from "@/lib/server/turn";

const Context = z.object({
  /** Absent during consent and fatigue questions: STT + intent only, no scoring. */
  itemId: z.string().min(1).max(60).optional(),
  hintLevel: z.coerce.number().int().min(0).max(3),
  mockTranscript: z.string().max(2000).optional(),
  mockConfidence: z.coerce.number().min(0).max(1).optional(),
  /** Transcript from the browser Web Speech API (lower quality fallback). */
  browserTranscript: z.string().max(2000).optional(),
});

/**
 * One patient turn for the browser call screen (which runs the engine itself).
 * The Turn row is written with its attempt by /attempts, because only the
 * engine knows what the coach said and how the item ended.
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/sessions/[id]/turn">) => {
  const { session } = await requireCallSession((await ctx.params).id);
  if (session.status !== "in_progress") throw new ApiError(409, "session_closed", "Session already ended");

  const form = await req.formData().catch(() => {
    throw new ApiError(400, "invalid_form", "Expected multipart form data");
  });
  const input = parse(Context, Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  const audio = form.get("audio");

  const row = input.itemId ? await prisma.item.findUnique({ where: { id: input.itemId } }) : null;
  if (input.itemId && !row) throw new ApiError(404, "item_not_found", "Unknown item");

  const result = await runTurn({
    patient: session.patient,
    item: row ? toCatalogItem(row) : null,
    transcript: input.mockTranscript ?? input.browserTranscript,
    confidence: input.mockConfidence,
    audio: audio instanceof File ? audio : null,
  });
  return ok(result);
});
