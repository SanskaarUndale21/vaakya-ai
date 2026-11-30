import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar, Wordmark } from "@/components/brand";
import { LogoutButton } from "@/components/logout-button";
import { ProviderStatus } from "@/components/provider-status";
import { currentTherapist } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const t = await currentTherapist();
  if (!t) redirect("/login");
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="no-print bg-neel-deep text-white">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/dashboard" className="rounded-md text-white" aria-label="Vaakya.ai, patients">
            <Wordmark />
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <ProviderStatus />
            <span className="hidden items-center gap-2 text-sm text-white/85 md:inline-flex">
              <Avatar name={t.name.replace(/^Dr\.?\s*/, "")} />
              {t.name}
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      <footer className="no-print mx-auto w-full max-w-6xl px-4 pb-8 text-xs text-muted-foreground sm:px-6">
        Practice support only. Vaakya never diagnoses or advises on medicines; every flag goes to the therapist.
      </footer>
    </div>
  );
}
