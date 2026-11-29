import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-semibold">Not found</h1>
      <p className="text-muted-foreground">This page does not exist, or it belongs to another therapist.</p>
      <Link href="/dashboard" className="text-primary underline underline-offset-4">Back to dashboard</Link>
    </main>
  );
}
