"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LANG_LABEL, LANGS, type Lang } from "@/lib/types";
import { cn } from "@/lib/utils";

export type PatientFormValues = {
  name: string;
  honorificName: string;
  age: number | "";
  knownLanguages: Lang[];
  preferredLanguage: Lang | "";
  caregiverName: string;
  caregiverPhone: string;
  callTime: string;
  notes: string;
  recordingConsent: boolean;
};

type Issue = { path: (string | number)[]; message: string };

export function PatientForm({ patientId, initial }: { patientId?: string; initial?: PatientFormValues }) {
  const router = useRouter();
  const [v, setV] = useState<PatientFormValues>(
    initial ?? {
      name: "",
      honorificName: "",
      age: "",
      knownLanguages: [],
      preferredLanguage: "",
      caregiverName: "",
      caregiverPhone: "",
      callTime: "10:00",
      notes: "",
      recordingConsent: false,
    },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof PatientFormValues>(k: K, val: PatientFormValues[K]) => setV((p) => ({ ...p, [k]: val }));

  const toggleLang = (l: Lang) => {
    const next = v.knownLanguages.includes(l) ? v.knownLanguages.filter((x) => x !== l) : [...v.knownLanguages, l];
    setV((p) => ({
      ...p,
      knownLanguages: next,
      preferredLanguage: p.preferredLanguage && next.includes(p.preferredLanguage) ? p.preferredLanguage : (next[0] ?? ""),
    }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!v.knownLanguages.length) local.knownLanguages = "Pick at least one language";
    if (!v.preferredLanguage || !v.knownLanguages.includes(v.preferredLanguage)) local.preferredLanguage = "Preferred language must be one of the known languages";
    if (!patientId && !v.recordingConsent) local.recordingConsent = "Consent is needed before voice practice can be recorded";
    setErrors(local);
    if (Object.keys(local).length) return;

    setSaving(true);
    const res = await fetch(patientId ? `/api/patients/${patientId}` : "/api/patients", {
      method: patientId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...v, age: Number(v.age), caregiverName: v.caregiverName || null, caregiverPhone: v.caregiverPhone || null, notes: v.notes || null }),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      const body = res ? await res.json().catch(() => null) : null;
      const issues: Issue[] = body?.error?.details ?? [];
      setErrors(Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message])));
      toast.error(body?.error?.message ?? "Could not save");
      return;
    }
    const { patient } = await res.json();
    toast.success(patientId ? "Patient updated" : "Patient created");
    router.push(`/patients/${patient.id}`);
    router.refresh();
  }

  async function deleteAll() {
    const res = await fetch(`/api/patients/${patientId}`, { method: "DELETE" });
    if (!res.ok) return void toast.error("Could not delete patient data");
    toast.success("All patient data deleted");
    router.push("/dashboard");
    router.refresh();
  }

  const err = (k: string) => errors[k] && <p className="text-sm font-medium text-danger" id={`${k}-err`}>{errors[k]}</p>;

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-7 rounded-2xl border bg-card p-5 sm:p-7" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" id="name" error={err("name")}>
          <Input id="name" required value={v.name} onChange={(e) => set("name", e.target.value)} placeholder="Ramesh Patil" />
        </Field>
        <Field label="How Vaakya addresses them" id="honorificName" hint="e.g. Ramesh avare, Kamala ji" error={err("honorificName")}>
          <Input id="honorificName" required value={v.honorificName} onChange={(e) => set("honorificName", e.target.value)} />
        </Field>
        <Field label="Age" id="age" error={err("age")}>
          <Input id="age" type="number" min={18} max={110} required value={v.age} onChange={(e) => set("age", e.target.value === "" ? "" : Number(e.target.value))} />
        </Field>
        <Field label="Daily call time" id="callTime" error={err("callTime")}>
          <Input id="callTime" type="time" required value={v.callTime} onChange={(e) => set("callTime", e.target.value)} />
        </Field>
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Known languages</legend>
        <div className="flex flex-wrap gap-2">
          {LANGS.map((l) => {
            const on = v.knownLanguages.includes(l);
            return (
              <button
                type="button"
                key={l}
                aria-pressed={on}
                onClick={() => toggleLang(l)}
                className={cn("h-10 rounded-full border px-4 text-sm font-medium transition-colors", on ? "border-neel bg-neel text-white dark:text-neel-deep" : "bg-background hover:bg-accent")}
              >
                {LANG_LABEL[l]}
              </button>
            );
          })}
        </div>
        {err("knownLanguages")}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Preferred language (Vaakya speaks this)</legend>
        <div className="flex flex-wrap gap-2">
          {v.knownLanguages.length === 0 && <p className="text-sm text-muted-foreground">Pick known languages first.</p>}
          {v.knownLanguages.map((l) => (
            <label key={l} className={cn("flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium", v.preferredLanguage === l && "border-neel bg-neel-soft text-neel")}>
              <input type="radio" name="preferred" className="accent-[var(--primary)]" checked={v.preferredLanguage === l} onChange={() => set("preferredLanguage", l)} />
              {LANG_LABEL[l]}
            </label>
          ))}
        </div>
        {err("preferredLanguage")}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Caregiver name" id="caregiverName" error={err("caregiverName")}>
          <Input id="caregiverName" value={v.caregiverName} onChange={(e) => set("caregiverName", e.target.value)} placeholder="Sunita (daughter)" />
        </Field>
        <Field label="Caregiver phone" id="caregiverPhone" error={err("caregiverPhone")}>
          <Input id="caregiverPhone" type="tel" value={v.caregiverPhone} onChange={(e) => set("caregiverPhone", e.target.value)} placeholder="+91 98450 12345" />
        </Field>
      </div>

      <Field label="Therapist notes (never spoken)" id="notes" error={err("notes")}>
        <Textarea id="notes" rows={4} value={v.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>

      <div className="space-y-1">
        <label className="flex items-start gap-3 rounded-xl bg-haldi-soft p-4 text-[15px] text-foreground">
          <Checkbox checked={v.recordingConsent} onCheckedChange={(c) => set("recordingConsent", c === true)} aria-describedby="recordingConsent-err" className="mt-0.5" />
          <span>Patient/caregiver has agreed to voice recordings for therapy review.</span>
        </label>
        {err("recordingConsent")}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t pt-5">
        <Button type="submit" size="lg" disabled={saving}>{saving ? "Saving…" : patientId ? "Save changes" : "Create patient"}</Button>
        <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
        {patientId && (
          <Dialog>
            <DialogTrigger asChild>
              <Button type="button" variant="destructive" className="ml-auto">Delete all patient data</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete all data for {v.name}?</DialogTitle>
                <DialogDescription>
                  This permanently deletes the patient, their plan, every session, transcript, flag and voice recording. It cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild><Button variant="outline">Keep data</Button></DialogClose>
                <Button variant="destructive" onClick={deleteAll}>Delete everything</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </form>
  );
}

function Field({ label, id, hint, error, children }: { label: string; id: string; hint?: string; error?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error}
    </div>
  );
}
