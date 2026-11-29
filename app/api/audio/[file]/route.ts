import { readFile } from "node:fs/promises";
import path from "node:path";
import { ApiError, handle, requireTherapist } from "@/lib/api";
import { AUDIO_DIR } from "@/lib/adapters/config";
import { prisma } from "@/lib/db";
import { AUDIO_MIME } from "@/lib/server/turn";

/** Streams a recording only to the therapist who owns the patient. */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/audio/[file]">) => {
  const t = await requireTherapist();
  const { file } = await ctx.params;
  if (!/^[a-f0-9]{32}\.(webm|ogg|m4a|wav|mp3)$/.test(file)) throw new ApiError(400, "bad_name", "Bad file name");
  const owned = await prisma.turn.findFirst({
    where: { audioPath: file, attempt: { session: { patient: { therapistId: t.id } } } },
    select: { id: true },
  });
  if (!owned) throw new ApiError(404, "not_found", "Recording not found");
  const data = await readFile(path.join(AUDIO_DIR, file)).catch(() => {
    throw new ApiError(404, "not_found", "Recording file missing");
  });
  return new Response(new Uint8Array(data), { headers: { "Content-Type": AUDIO_MIME[file.split(".")[1]] ?? "application/octet-stream", "Cache-Control": "private, no-store" } });
});
