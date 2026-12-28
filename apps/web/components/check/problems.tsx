"use client";

import { wording } from "@bill-check/core";
import { Button } from "@/components/ui/button";
import { Failed } from "./failed";
import { check, useCheck } from "./use-check";

/** Something could not be saved, or the app was updated. */
export function Problems() {
  const { problem, updated } = useCheck();
  return (
    <>
      {problem && <Failed />}
      <div role="alert" className="empty:hidden">
        {updated && (
          <Button size="touch" className="w-full" onClick={check.reload}>
            {wording.updated}
          </Button>
        )}
      </div>
    </>
  );
}
