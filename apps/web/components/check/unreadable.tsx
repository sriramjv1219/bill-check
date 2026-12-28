"use client";

import { say, statusOf } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import type { ReadingView } from "@/lib/check/reading";
import { Choose } from "./choose";
import { Problems } from "./problems";
import { Refusals } from "./refusals";
import { check, useCheck } from "./use-check";

/** One page that is hard to read. The family takes it again, or goes on without it. */
export function Unreadable({
  page,
  reading: { bill, pages },
}: {
  page: number;
  reading: ReadingView;
}) {
  const { adding } = useCheck();
  const others = pages.map((one, i) => statusOf(bill, one, i + 1) === "read");
  others.splice(page - 1, 1);
  const othersAreFine = others.length > 0 && others.every(Boolean);
  return (
    <Screen
      // The next page is another question, so its heading is read out again.
      key={page}
      heading={say.hardToRead(page)}
      selectOnLoad
      step={2}
      actions={
        <>
          <Choose
            label={say.takeAgain(page)}
            accept="image/*"
            camera
            main
            onChoose={(files) => check.retake(page, files)}
          />
          <Button
            size="touch"
            variant="outline"
            className="border-input data-disabled:opacity-50"
            disabled={adding}
            focusableWhenDisabled
            onClick={() => check.continueWithout(page)}
          >
            {say.withoutPage(page)}
          </Button>
        </>
      }
    >
      <Problems />
      <Refusals />
      <p>{say.clearerHelps(page, othersAreFine)}</p>
    </Screen>
  );
}
