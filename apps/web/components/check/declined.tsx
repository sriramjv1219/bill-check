"use client";

import Link from "next/link";
import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Term } from "@/components/term";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { check } from "./use-check";

export function Declined() {
  const { heading, stopped, ask, readAgain, back } = wording.declined;
  return (
    <Screen
      heading={heading}
      selectOnLoad
      step={1}
      actions={
        <>
          <Button size="touch" onClick={check.begin}>
            {readAgain}
          </Button>
          <Link
            href="/"
            className={cn(
              buttonVariants({ size: "touch", variant: "outline" }),
            )}
          >
            {back}
          </Link>
        </>
      }
    >
      <p>{stopped}</p>
      <p>
        {ask.before}
        <Term {...wording.terms.itemisedBill} />
        {ask.after}
      </p>
    </Screen>
  );
}
