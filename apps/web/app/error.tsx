"use client";

import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { StartAgain } from "@/components/start-again";

// A screen like any other, so the Menu and "Discard everything" stay in reach.
export default function Failed() {
  return <Screen heading={wording.failed.heading} actions={<StartAgain />} />;
}
