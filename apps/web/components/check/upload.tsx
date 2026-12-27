"use client";

import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Failed } from "./failed";
import { check, useCheck } from "./use-check";

// F2 adds the photos and PDFs.
export function Upload() {
  const { problem } = useCheck();
  return (
    <Screen
      heading={wording.upload.heading}
      selectOnLoad
      step={2}
      onBack={check.back}
    >
      {problem && <Failed />}
      <p>{wording.upload.notReady}</p>
    </Screen>
  );
}
