import type { Metadata } from "next";
import { wording } from "@bill-check/core";
import { CheckScreens } from "@/components/check/screens";

export const metadata: Metadata = { title: wording.consent.heading };

export default function CheckPage() {
  return <CheckScreens />;
}
