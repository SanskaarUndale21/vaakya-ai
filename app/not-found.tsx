import Link from "next/link";
import { VaakyaMark } from "@/components/brand";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <VaakyaMark className="size-12 text-neel" />
      <h1 className="text-3xl font-semibold">Page not found</h1>
      <p className="text-muted-foreground">This page does not exist, or it belongs to another therapist.</p>
      <Link href="/dashboard" className="font-medium text-neel underline underline-offset-4">Back to patients</Link>
    </main>
  );
}
