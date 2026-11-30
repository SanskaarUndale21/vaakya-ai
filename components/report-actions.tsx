"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReportActions() {
  return (
    <Button onClick={() => window.print()}>
      <Printer className="size-4" aria-hidden /> Print / Save as PDF
    </Button>
  );
}
