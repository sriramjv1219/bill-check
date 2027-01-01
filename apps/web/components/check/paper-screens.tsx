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
import { useCheck } from "./use-check";

/** F6: the screens from "Choose what to ask" to "Before you go". */
export function PaperScreens({
  screen,
  reading: { bill, pages },
  items,
}: {
  screen: PaperScreen;
  reading: ReadingView;
  /** Null for a moment after a reload. */
  items: Items | null;
}) {
  const { answers } = useCheck();
  const moment = answers.moment!;
  const input = useMemo(
    () => items && toPaperInput(bill, pages, items, moment),
    [bill, pages, items, moment],
  );
  if (!input) return <Screen />;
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
      return <Leaving downloaded={!!bill.downloaded} />;
  }
}
