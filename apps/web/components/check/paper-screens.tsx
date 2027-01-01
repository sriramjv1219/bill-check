"use client";

import { useMemo } from "react";
import type { Items } from "@bill-check/core";
import { Screen } from "@/components/screen";
import type { PaperScreen } from "@/lib/check/saved";
import type { ReadingView } from "@/lib/check/reading";
import { toPaperInput } from "@/lib/papers/input";
import { ChoosePoints } from "./choose-points";
import { Leaving } from "./leaving";
import { Letter } from "./letter";
import { PaperView } from "./paper-view";
import { Papers } from "./papers";
import { Problems } from "./problems";
import { SaveCopy } from "./save-copy";
import { check, useCheck } from "./use-check";

/** F6: the screens from "Choose what to ask" to "Before you go". */
export function PaperScreens({
  screen,
  reading,
  items,
}: {
  screen: PaperScreen;
  reading: ReadingView;
  /** Null for a moment after a reload. */
  items: Items | null;
}) {
  const { answers } = useCheck();
  const { bill, pages } = reading;
  const moment = answers.moment!;
  // Typing in a letter changes the saved record, and nothing of the bill. The checks are not run again for that.
  const checked = JSON.stringify({
    ...bill,
    letters: undefined,
    downloaded: undefined,
    ratings: undefined,
    usefulness: undefined,
    recommend: undefined,
    plan: undefined,
    copy: undefined,
    aiTags: undefined,
    counted: undefined,
  });
  const made = useMemo(
    () => items && toPaperInput(JSON.parse(checked), pages, items, moment),
    [checked, pages, items, moment],
  );
  const input = made && { ...made, marks: bill.marks ?? {} };
  // Without the item list nothing can be shown, and what went wrong has to be said.
  if (!input)
    return (
      <Screen onBack={() => void check.leavePapers()}>
        <Problems />
      </Screen>
    );
  switch (screen) {
    case "choose":
      return <ChoosePoints input={input} />;
    case "papers":
      return <Papers input={input} letters={bill.letters} />;
    case "summary":
    case "report":
      return <PaperView kind={screen} input={input} />;
    case "query":
    case "item":
      return (
        <Letter
          key={screen}
          kind={screen}
          input={input}
          own={bill.letters?.[screen]}
        />
      );
    case "leaving":
      return <Leaving input={input} bill={bill} />;
    case "save":
      return <SaveCopy reading={reading} items={items!} />;
  }
}
