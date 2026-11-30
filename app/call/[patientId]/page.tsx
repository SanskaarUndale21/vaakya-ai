import { notFound, redirect } from "next/navigation";
import { CallScreen } from "@/components/call/call-screen";
import { providerConfig } from "@/lib/adapters/config";
import { currentPatient, currentTherapist } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const metadata = { title: "Practice call · Vaakya.ai" };

export default async function CallPage(props: PageProps<"/call/[patientId]">) {
  const { patientId } = await props.params;
  const t = await currentTherapist();
  const self = t ? null : await currentPatient();
  if (!t && !self) redirect("/login");
  const patient = t
    ? await prisma.patient.findFirst({ where: { id: patientId, therapistId: t.id } })
    : self!.id === patientId
      ? self
      : null;
  if (!patient) notFound();
  const cfg = providerConfig();
  return (
    <CallScreen
      patient={{
        id: patient.id,
        name: patient.name,
        caregiverName: patient.caregiverName,
        caregiverPhone: patient.caregiverPhone,
        preferredLanguage: patient.preferredLanguage,
      }}
      demoMode={cfg.stt === "mock"}
      sttProvider={cfg.stt}
      notices={cfg.notices}
      backHref={t ? "/dashboard" : "/patient"}
    />
  );
}
