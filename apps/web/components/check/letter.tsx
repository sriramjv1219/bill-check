"use client";

import { useId } from "react";
import { type OwnLetter, type PaperInput } from "@bill-check/core";

import {
  accusingWord,
  letterBasis,
  letterText,
  willAsk,
  type LetterKind,
  paperWords,
  sayPapers,
} from "@bill-check/core/papers";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Info } from "./info";
import { Problems } from "./problems";
import { UndrawnNote } from "./undrawn-note";
import { useDownload } from "./use-download";
import { check } from "./use-check";

const words = paperWords.letter;

/** F6 S69-S71: one of the two letters. The family may change any word of it. */
export function Letter({
  kind,
  input,
  own,
}: {
  kind: LetterKind;
  input: PaperInput;
  own: OwnLetter | undefined;
}) {
  const id = useId();
  const { download, failed, busy } = useDownload(input);
  const back = () => void check.leaveLetter();
  const name = paperWords.names[kind];
  // S69.2, Q9: without a question there is no query letter, also if they had changed one. Their words are kept.
  if (kind === "query" && !willAsk(input).length) {
    const hasPoints = !!input.result?.findings.length;
    return (
      <Screen
        heading={words.none.heading}
        selectOnLoad
        step={4}
        onBack={back}
        actions={
          <Button
            size="touch"
            onClick={() =>
              void check.openPaper(hasPoints ? "choose" : "papers")
            }
          >
            {hasPoints ? paperWords.choose.open : paperWords.papers.back}
          </Button>
        }
      >
        <Problems />
        <p>{words.none.text}</p>
      </Screen>
    );
  }
  const basis = letterBasis(kind, input);
  const text = own?.text ?? letterText(kind, input);
  const isStale = !!own && own.basis !== basis;
  const word = accusingWord(text);
  return (
    <Screen
      heading={name}
      selectOnLoad
      step={4}
      onBack={back}
      actions={
        <Button
          size="touch"
          disabled={busy}
          onClick={() => void download(kind, own?.text)}
        >
          {paperWords.papers.download}
        </Button>
      }
    >
      <Problems />
      {failed && <p role="alert">{paperWords.pdf.failed}</p>}
      {isStale && (
        <Info heading={words.changed[kind].heading}>
          <p>{words.changed[kind].text}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="touch"
              variant="outline"
              className="border-input"
              onClick={() => void check.saveLetter(kind, { text, basis })}
            >
              {words.keep}
            </Button>
            <Button
              size="touch"
              variant="outline"
              className="border-input"
              onClick={() => void check.saveLetter(kind, null)}
            >
              {words.fresh}
            </Button>
          </div>
        </Info>
      )}
      <p>{words.edit}</p>
      <label htmlFor={id} className="font-semibold">
        {words.label}
      </label>
      <textarea
        id={id}
        // Some browsers send typed words to their maker to check the spelling.
        spellCheck={false}
        className="min-h-96 w-full rounded-lg border border-input p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-solid"
        value={text}
        onChange={({ target }) =>
          void check.saveLetter(kind, {
            text: target.value,
            // A letter in their own words stays marked as made from what it was first made from.
            basis: own?.basis ?? basis,
          })
        }
      />
      <div aria-live="polite">
        {word && <p className="font-semibold">{sayPapers.word(word)}</p>}
      </div>
      <UndrawnNote text={text} />
      <section className="grid gap-2 rounded-lg border p-4">
        <h2 className="text-lg font-bold">{words.printed}</h2>
        <p>{paperWords.disclaimers[kind]}</p>
      </section>
    </Screen>
  );
}
