"use client";

import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Finished } from "./later";
import { useCheck } from "./use-check";

export function Ended() {
  const { ended, copy } = useCheck();
  const { heading, again, ...reasons } = wording.ended;
  if (ended === "finished" || ended === "finished_after_death")
    return (
      <Finished afterDeath={ended === "finished_after_death"} copy={copy} />
    );
  return (
    <Screen
      heading={heading}
      selectOnLoad
      actions={
        // A full page load, so nothing of the old check is left in memory.
        <Button size="touch" onClick={() => location.replace("/")}>
          {again}
        </Button>
      }
    >
      <p>{reasons[ended]}</p>
    </Screen>
  );
}
