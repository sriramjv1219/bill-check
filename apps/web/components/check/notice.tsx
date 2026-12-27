"use client";

import { useEffect, useRef } from "react";
import { wording } from "@bill-check/core";
import { useCheck } from "./use-check";

/** What happened to the check before, on a fresh Start or Consent. */
export function Notice() {
  const { notice } = useCheck();
  const line = useRef<HTMLParagraphElement>(null);

  // The screen may already be open and scrolled down when the notice appears.
  useEffect(() => {
    if (notice) line.current?.scrollIntoView({ block: "center" });
  }, [notice]);

  return (
    notice && (
      <p ref={line} role="alert" className="font-semibold">
        {wording[notice]}
      </p>
    )
  );
}
