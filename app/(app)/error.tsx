"use client";

import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-md space-y-4 rounded-2xl border bg-card px-6 py-12 text-center">
      <h1 className="text-2xl font-semibold">This page did not load</h1>
      <p className="text-muted-foreground">Saved sessions, scores and flags are not affected. Try loading it again.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
