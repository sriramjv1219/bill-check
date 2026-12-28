"use client";

import { wording } from "@bill-check/core";
import { Notice } from "@/components/notice";
import { StartAgain } from "@/components/start-again";
import "./globals.css";

// No Menu here: it needs what the layout starts, and the layout is what failed.
export default function GlobalError() {
  return (
    <html lang="en-IN">
      <body>
        <Notice heading={wording.failed.heading}>
          <StartAgain />
        </Notice>
      </body>
    </html>
  );
}
