import { ApiError, handle, ok, readJson } from "@/lib/api";
import { verifyValue } from "@/lib/auth";
import { finishPhoneCall, type SarvamCallWebhook } from "@/lib/server/phone-call";

/**
 * Sarvam Instant Outbound result webhook. Authenticated by an HMAC token we put in the URL when
 * placing the call (Sarvam does not sign webhooks), bound to the session id in the metadata.
 */
export const POST = handle(async (req: Request) => {
  const token = new URL(req.url).searchParams.get("token");
  const body = (await readJson(req)) as SarvamCallWebhook;
  const sessionId = String(body.webhook_config?.metadata?.session_id ?? "");
  if (!sessionId || !verifyValue("call", sessionId, token)) throw new ApiError(401, "bad_token", "Invalid webhook token");
  return ok(await finishPhoneCall(sessionId, body));
});
