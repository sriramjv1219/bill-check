"use client";

import Link from "next/link";
import { wording } from "@bill-check/core";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { check } from "./use-check";

/** "Check a bill" on Start. */
export function Begin() {
  return (
    <Link
      href="/check"
      onNavigate={check.begin}
      className={cn(buttonVariants({ size: "touch" }))}
    >
      {wording.start.begin}
    </Link>
  );
}
