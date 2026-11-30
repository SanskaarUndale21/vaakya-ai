"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneOutgoing } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Real phone call through a Sarvam voice agent. Disabled (with the reason) when not configured. */
export function PhoneCallButton({ patientId, enabled, reason }: { patientId: string; enabled: boolean; reason: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  const call = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/patients/${patientId}/phone-call`, { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message ?? "Call failed");
      toast.success(
        body.webhook
          ? "Calling the caregiver's phone. Results appear in Sessions when the call ends."
          : "Calling the caregiver's phone. Set PUBLIC_BASE_URL to get results back automatically.",
      );
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Call failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant="outline" size="sm" onClick={call} disabled={!enabled || busy} title={enabled ? "Sarvam voice agent calls the caregiver's phone" : reason}>
      <PhoneOutgoing className="size-4" aria-hidden /> {busy ? "Calling…" : "Call on phone"}
    </Button>
  );
}
