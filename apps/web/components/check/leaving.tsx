"use client";

import { paperWords } from "@bill-check/core/papers";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Info } from "./info";
import { Problems } from "./problems";
import { check } from "./use-check";

const words = paperWords.leaving;

/** F6 S74: "Before you go". Ratings and saving come with F7 (Q6). */
export function Leaving({ downloaded }: { downloaded: boolean }) {
  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={5}
      onBack={() => void check.openPaper("papers")}
      actions={
        <Button size="touch" onClick={() => void check.finish()}>
          {words.finish}
        </Button>
      }
    >
      <Problems />
      {downloaded ? (
        <p>{words.downloaded}</p>
      ) : (
        <Info heading={words.nothing}>
          <p>{words.erased}</p>
          <Button
            size="touch"
            variant="outline"
            className="border-input"
            onClick={() => void check.openPaper("papers")}
          >
            {words.go}
          </Button>
        </Info>
      )}
    </Screen>
  );
}
