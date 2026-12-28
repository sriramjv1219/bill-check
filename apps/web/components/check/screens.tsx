"use client";

import { Screen } from "@/components/screen";
import { Consent } from "./consent";
import { Declined } from "./declined";
import { Ended } from "./ended";
import { Moment } from "./moment";
import { Password } from "./password";
import { Upload } from "./upload";
import { useCheck } from "./use-check";

/** Shows the screen the check is on. */
export function CheckScreens() {
  const { screen, asking } = useCheck();
  // Also after "← Back" while files were being added: adding waits for the answer.
  if (asking) return <Password asking={asking} />;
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
      return <Upload />;
    case "ended":
      return <Ended />;
  }
}
