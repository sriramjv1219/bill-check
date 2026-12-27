"use client";

import { useEffect, useRef } from "react";
import { wording } from "@bill-check/core";

// Whether a screen has been shown since the page was loaded.
let shownBefore = false;

/** The heading of a screen. After a move it is selected, so a screen reader says where the family is now. */
export function Heading({
  text,
  selectOnLoad = false,
}: {
  text: string;
  /** For a screen that appears a moment after the page: the browser has not read it out yet. */
  selectOnLoad?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (shownBefore || selectOnLoad) {
      scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
    shownBefore = true;
  }, [selectOnLoad]);

  // The screens of a check share one address, so Next.js does not change the title between them.
  useEffect(() => {
    if (selectOnLoad) document.title = `${text} | ${wording.appName}`;
  }, [text, selectOnLoad]);

  return (
    <h1
      ref={heading}
      tabIndex={-1}
      className="text-2xl font-bold text-balance outline-none"
    >
      {text}
    </h1>
  );
}
