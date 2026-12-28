"use client";

import { wording } from "@bill-check/core";
import { Button } from "./ui/button";

/** The way on after an unexpected failure. */
export function StartAgain() {
  return (
    // A full page load, so nothing broken is kept in memory.
    <Button size="touch" onClick={() => location.replace("/")}>
      {wording.failed.again}
    </Button>
  );
}
