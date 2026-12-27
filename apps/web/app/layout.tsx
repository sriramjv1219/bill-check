import type { Metadata } from "next";
import { wording } from "@bill-check/core";
import "./globals.css";
import { Geist } from "next/font/google";
import { Starter } from "@/components/check/starter";
import { StillThere } from "@/components/check/still-there";
import { cn } from "@/lib/utils";

const geist = Geist({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: { default: wording.appName, template: `%s | ${wording.appName}` },
  description: wording.appDescription,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={cn("font-sans", geist.variable)}>
      <body>
        {children}
        <StillThere />
        <Starter />
      </body>
    </html>
  );
}
