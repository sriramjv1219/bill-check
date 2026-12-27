import type { Metadata } from "next";
import Link from "next/link";
import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: wording.notFound.heading };

export default function NotFound() {
  const { heading, back } = wording.notFound;
  return (
    <Screen
      heading={heading}
      actions={
        <Link href="/" className={cn(buttonVariants({ size: "touch" }))}>
          {back}
        </Link>
      }
    />
  );
}
