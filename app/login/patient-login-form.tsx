"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PatientLoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/patient-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: fd.get("phone"), pin: String(fd.get("pin") ?? "").trim() }),
    }).catch(() => null);
    setPending(false);
    if (!res?.ok) {
      const body = res ? await res.json().catch(() => null) : null;
      setError(body?.error?.message ?? "Could not log in. Check your connection.");
      return;
    }
    router.replace("/patient");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-5">
      <div className="space-y-2">
        <Label htmlFor="phone" className="text-base">Family phone number</Label>
        <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="98450 12345" className="h-14 bg-card text-xl" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="pin" className="text-base">PIN from your therapist</Label>
        <Input id="pin" name="pin" type="password" inputMode="numeric" pattern="\d{4,6}" maxLength={6} required className="h-14 bg-card text-xl tracking-[0.4em]" />
      </div>
      {error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-base text-danger">{error}</p>}
      <Button type="submit" className="h-14 w-full text-lg" disabled={pending}>
        {pending ? "Opening…" : "Open my practice"}
      </Button>
    </form>
  );
}
