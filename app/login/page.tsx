import { redirect } from "next/navigation";
import { VaakyaMark, Wordmark } from "@/components/brand";
import { currentPatient, currentTherapist } from "@/lib/auth";
import { LoginForm } from "./login-form";
import { PatientLoginForm } from "./patient-login-form";

export const metadata = { title: "Log in · Vaakya.ai" };

const GREETINGS = [
  { text: "ನಮಸ್ಕಾರ", lang: "kn" },
  { text: "नमस्ते", lang: "hi" },
  { text: "नमस्कार", lang: "mr" },
  { text: "Hello", lang: "en" },
];

export default async function LoginPage(props: PageProps<"/login">) {
  if (await currentTherapist()) redirect("/dashboard");
  if (await currentPatient()) redirect("/patient");
  const sp = await props.searchParams;
  const asPatient = sp.as === "patient";
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/dashboard";
  const mock = process.env.HIDE_DEMO_LOGIN !== "1";
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative flex flex-col justify-between overflow-hidden bg-neel-deep px-6 py-8 text-white sm:px-10 lg:px-14 lg:py-12">
        <Wordmark className="text-2xl" />
        <div className="relative z-10 my-10 lg:my-0">
          <ul className="space-y-1 font-display text-5xl leading-[1.1] font-semibold sm:text-6xl lg:text-7xl">
            {GREETINGS.map((g, i) => (
              <li key={g.lang} lang={g.lang} className={i === 0 ? "text-haldi" : i === 3 ? "text-white" : "text-white/75"}>
                {g.text}
              </li>
            ))}
          </ul>
          <p className="mt-8 max-w-md text-lg text-white/80">
            Daily speech practice for stroke survivors, in the languages they think in. You set the plan, a slow and kind voice runs the practice, and you review every answer.
          </p>
        </div>
        <p className="relative z-10 hidden text-sm text-white/60 lg:block">Kannada, Hindi, Marathi and English, mixed the way families speak.</p>
        <VaakyaMark mono className="pointer-events-none absolute hidden lg:block -right-28 -bottom-40 size-[30rem] text-white/[0.05]" />
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <nav aria-label="Who is logging in" className="mb-6 grid grid-cols-2 rounded-full bg-muted p-1 text-sm font-medium">
            <a href="/login" aria-current={!asPatient ? "page" : undefined} className={`rounded-full px-3 py-2.5 text-center ${!asPatient ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
              I&apos;m a therapist
            </a>
            <a href="/login?as=patient" aria-current={asPatient ? "page" : undefined} className={`rounded-full px-3 py-2.5 text-center ${asPatient ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
              Patient or family
            </a>
          </nav>
          {asPatient ? (
            <>
              <h1 className="text-3xl font-semibold">Your daily practice</h1>
              <p className="mt-1 text-lg text-muted-foreground">Use the family phone number and the PIN your therapist gave you.</p>
              <PatientLoginForm />
              {mock && (
                <p className="mt-6 rounded-xl bg-haldi-soft px-4 py-3 text-sm text-haldi-ink">
                  Demo patient: 98450 12345 / PIN 1234 (Ramesh Patil)
                </p>
              )}
            </>
          ) : (
            <>
              <h1 className="text-3xl font-semibold">Log in</h1>
              <p className="mt-1 text-muted-foreground">For therapists: plans, sessions and reports.</p>
              <LoginForm next={next} />
              {mock && (
                <p className="mt-6 rounded-xl bg-haldi-soft px-4 py-3 text-sm text-haldi-ink">
                  Demo login: demo@vaakya.ai / vaakya123
                </p>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
