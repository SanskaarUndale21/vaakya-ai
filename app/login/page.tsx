import { redirect } from "next/navigation";
import { currentTherapist } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata = { title: "Log in · Vaakya.ai" };

export default async function LoginPage(props: PageProps<"/login">) {
  if (await currentTherapist()) redirect("/dashboard");
  const sp = await props.searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/dashboard";
  const mock = process.env.HIDE_DEMO_LOGIN !== "1";
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-4xl" aria-hidden>🗣️</p>
          <h1 className="mt-2 text-3xl font-semibold text-primary">Vaakya.ai</h1>
          <p className="mt-1 text-muted-foreground">Daily speech practice, in their own language.</p>
        </div>
        <LoginForm next={next} />
        {mock && (
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Demo login: demo@vaakya.ai / vaakya123
          </p>
        )}
      </div>
    </main>
  );
}
