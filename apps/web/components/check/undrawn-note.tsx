"use client";

import { paperWords } from "@bill-check/core/papers";
import { useEffect, useState } from "react";

import { loadMaker } from "@/lib/papers/load";
import type { Maker } from "@/lib/papers/make";

/** F6 S72.3: says before the download that some characters will show as "?". */
export function UndrawnNote({ text }: { text: string }) {
  const [maker, setMaker] = useState<Maker | null>(null);
  useEffect(() => {
    let isShown = true;
    // Without the builder there is no download either, and that says so itself.
    loadMaker().then(
      (loaded) => isShown && setMaker(loaded),
      () => {},
    );
    return () => {
      isShown = false;
    };
  }, []);
  return (
    maker &&
    !maker.canDraw(text) && (
      <p role="status" className="rounded-lg border p-3">
        {paperWords.pdf.characters}
      </p>
    )
  );
}
