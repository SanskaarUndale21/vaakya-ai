import { PatientForm } from "@/components/patient-form";

export const metadata = { title: "New patient · Vaakya.ai" };

export default function NewPatientPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">New patient</h1>
        <p className="mt-1 text-muted-foreground">Who they are, the languages they speak at home, and when Vaakya should call.</p>
      </div>
      <PatientForm />
    </div>
  );
}
