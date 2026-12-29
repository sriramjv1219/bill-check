"use client";

import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import type { ReadingView } from "@/lib/check/reading";
import { Problems } from "./problems";
import { readingActions, ReadingNow } from "./reading-now";
import { check, useCheck } from "./use-check";

export function Reading({ reading }: { reading: ReadingView }) {
  const { problem } = useCheck();
  return (
    <Screen
      heading={wording.reading.heading}
      selectOnLoad
      step={2}
      actions={
        problem ? (
          <Button size="touch" onClick={check.tryAgain}>
            {wording.reading.signal.again}
          </Button>
        ) : (
          readingActions(reading)
        )
      }
    >
      <Problems />
      <ReadingNow reading={reading} />
    </Screen>
  );
}
