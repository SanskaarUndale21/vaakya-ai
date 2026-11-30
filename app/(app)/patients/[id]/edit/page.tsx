import { notFound } from "next/navigation";
import { PatientForm } from "@/components/patient-form";
import { currentTherapist } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseLangs, type Lang } from "@/lib/types";

export const metadata = { title: "Edit patient · Vaakya.ai" };

export default async function EditPatientPage(props: PageProps<"/patients/[id]/edit">) {
  const t = (await currentTherapist())!;
  const { id } = await props.params;
  const p = await prisma.patient.findFirst({ where: { id, therapistId: t.id } });
  if (!p) notFound();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold">Edit {p.name}</h1>
      <PatientForm
        patientId={p.id}
        initial={{
          name: p.name,
          honorificName: p.honorificName,
          age: p.age,
          knownLanguages: parseLangs(p.knownLanguages),
          preferredLanguage: p.preferredLanguage as Lang,
          caregiverName: p.caregiverName ?? "",
          caregiverPhone: p.caregiverPhone ?? "",
          callTime: p.callTime,
          notes: p.notes ?? "",
          recordingConsent: p.recordingConsent,
        }}
      />
    </div>
  );
}
