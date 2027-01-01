"use client";

import { useState } from "react";
import {
  letterBasis,
  paperWords,
  sayPapers,
  willAsk,
  type OwnLetter,
  type PaperInput,
  type PaperKind,
} from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { loadMaker } from "@/lib/papers/load";
import { Problems } from "./problems";
import { useDownload } from "./use-download";
import { check } from "./use-check";

const words = paperWords.papers;

/** F6: "Your papers for the hospital". */
export function Papers({
  input,
  letters = {},
}: {
  input: PaperInput;
  letters?: Partial<Record<"query" | "item", OwnLetter>>;
}) {
  const { download, failed } = useDownload(input);
  const [waiting, setWaiting] = useState(false);
  const about: Record<PaperKind, string> = {
    ...words.about,
    query: sayPapers.asked(willAsk(input).length),
  };
  // A report of a bill that nothing could be read of has nothing to say.
  const kinds: PaperKind[] = input.result
    ? ["summary", "query", "item", "report"]
    : ["item"];

  /** S72.6: opens the paper instead, if there is something the family has to see before they download it. */
  const get = async (kind: PaperKind) => {
    const own = kind === "query" || kind === "item" ? letters[kind] : undefined;
    const isStale =
      !!own && own.basis !== letterBasis(kind as "query" | "item", input);
    const isEmpty = kind === "query" && !willAsk(input).length;
    if (isStale || isEmpty) return check.openPaper(kind);
    setWaiting(true);
    try {
      const maker = await loadMaker().catch(() => null);
      const text = own?.text ?? JSON.stringify(input);
      if (maker && !maker.canDraw(text)) return await check.openPaper(kind);
      await download(kind, own?.text);
    } finally {
      setWaiting(false);
    }
  };

  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={3}
      onBack={() => void check.leavePapers()}
      actions={
        <Button size="touch" onClick={() => void check.openPaper("leaving")}>
          {words.finish}
        </Button>
      }
    >
      <Problems />
      <p className="rounded-lg bg-muted p-3">{words.next[input.moment]}</p>
      {failed && <p role="alert">{paperWords.pdf.failed}</p>}
      <ul className="grid gap-3">
        {kinds.map((kind) => (
          <li key={kind} className="grid gap-3 rounded-lg border p-4">
            <div>
              <h2 className="text-lg font-bold">{paperWords.names[kind]}</h2>
              <p className="text-muted-foreground">{about[kind]}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                size="touch"
                variant="outline"
                className="border-input"
                onClick={() => void check.openPaper(kind)}
              >
                {words.open}
                <span className="sr-only"> {paperWords.names[kind]}</span>
              </Button>
              <Button
                size="touch"
                variant="outline"
                className="border-input"
                disabled={waiting}
                onClick={() => void get(kind)}
              >
                {words.download}
                <span className="sr-only"> {paperWords.names[kind]}</span>
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">{words.onPhone}</p>
    </Screen>
  );
}
