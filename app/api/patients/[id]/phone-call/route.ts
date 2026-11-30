import { handle, ok, requirePatient } from "@/lib/api";
import { placePhoneCall } from "@/lib/server/phone-call";

/** Therapist presses "Call on phone": a Sarvam voice agent rings the caregiver's number. */
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/patients/[id]/phone-call">) => {
  const { patient } = await requirePatient((await ctx.params).id);
  return ok(await placePhoneCall(patient));
});
