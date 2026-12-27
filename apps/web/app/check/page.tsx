import type { Metadata } from "next";
import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";

export const metadata: Metadata = { title: wording.consent.heading };

// S2 adds the notice, the questions and the agreement.
export default function Check() {
  return <Screen heading={wording.consent.heading} />;
}
