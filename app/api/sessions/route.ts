import { z } from "zod";
import { handle, ok, parse, readJson, requirePatient } from "@/lib/api";
import { createSession } from "@/lib/server/session-setup";

const Body = z.object({
  patientId: z.string().min(1),
  /** true: the server runs the engine (phone app, see /events). false: the browser runs it. */
  serverEngine: z.boolean().optional(),
});

/** Creates a session and returns the ordered item list plus everything the engine needs. */
export const POST = handle(async (req: Request) => {
  const { patientId, serverEngine } = parse(Body, await readJson(req));
  const { patient } = await requirePatient(patientId);
  return ok(await createSession(patient, { serverEngine: serverEngine ?? false }), { status: 201 });
});
