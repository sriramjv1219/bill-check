"use client";

import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Consent } from "./consent";
import { Declined } from "./declined";
import { Moment } from "./moment";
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
      return <Moment />;
    case "upload":
      // F2 adds the photos and PDFs.
      return (
        <Screen heading={wording.upload.heading} selectOnLoad>
          <p>{wording.upload.notReady}</p>
        </Screen>
      );
  }
}
