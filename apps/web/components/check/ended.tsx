"use client";

import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";

export function Ended() {
  const { heading, idle, again } = wording.ended;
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
      <p>{idle}</p>
    </Screen>
  );
}
