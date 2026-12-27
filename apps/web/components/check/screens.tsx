"use client";

import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Consent } from "./consent";
import { Declined } from "./declined";
import { useCheck } from "./use-check";

/** Shows the screen the check is on. */
export function CheckScreens() {
  const { screen } = useCheck();
  switch (screen) {
    case "opening":
      return <Screen />;
    case "consent":
      return <Consent />;
    case "declined":
      return <Declined />;
    case "moment":
      // S4 adds the three choices.
      return <Screen heading={wording.moment.heading} selectOnLoad />;
  }
}
