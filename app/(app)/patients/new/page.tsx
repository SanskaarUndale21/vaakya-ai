import { PatientForm } from "@/components/patient-form";

export const metadata = { title: "New patient · Vaakya.ai" };

export default function NewPatientPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">New patient</h1>
      <PatientForm />
    </div>
  );
}
