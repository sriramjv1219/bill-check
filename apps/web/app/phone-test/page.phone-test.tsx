import type { Metadata } from "next";
import { PhoneTests } from "@/components/phone-tests/phone-tests";

// Only in a private preview and in the test build, see lib/phone-tests/enabled.mts.

export const metadata: Metadata = {
  title: "Phone tests",
  robots: { index: false, follow: false },
};

export default function PhoneTestPage() {
  return <PhoneTests />;
}
