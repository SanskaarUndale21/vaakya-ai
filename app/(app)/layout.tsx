import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";
import { ProviderStatus } from "@/components/provider-status";
import { currentTherapist } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const t = await currentTherapist();
  if (!t) redirect("/login");
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="no-print border-b bg-card/80 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4">
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold text-primary">
            <span aria-hidden>🗣️</span> Vaakya.ai
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <ProviderStatus />
            <span className="hidden text-muted-foreground sm:inline">{t.name}</span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
