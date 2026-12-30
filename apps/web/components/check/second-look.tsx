"use client";

import { LoaderCircleIcon } from "lucide-react";
import {
  checkScreen,
  saySecondLook,
  sayUnconfirmed,
  secondLook as words,
  settings,
  type AfterLooks,
  type CheckBill,
  type Judged,
  type Unconfirmed,
} from "@bill-check/core";
import { Button } from "@/components/ui/button";
import { sentencesOf, titleOf } from "./finding";
import { Info } from "./info";
import { check } from "./use-check";

// What the first look says while doubtful rows are read again, and after that.

/** How it is going. Always the same box, because a screen reader only follows what was there before it changed. */
export function LookBox({
  looks,
  isPart,
  asked,
}: {
  /** How far it is, or null if nothing is still to come. */
  looks: { done: number; all: number } | null;
  /** Some of the bill was not checked. */
  isPart: boolean;
  asked: boolean;
}) {
  return (
    <section
      role="status"
      className="flex gap-3 rounded-lg border bg-muted p-4"
    >
      {looks && (
        <LoaderCircleIcon
          aria-hidden
          className="size-6 shrink-0 motion-safe:animate-spin"
        />
      )}
      <div className="grid gap-2">
        <h2 className="text-lg font-bold">
          {looks ? words.reading : words.ready}
        </h2>
        <p>
          {looks
            ? `${saySecondLook.done(looks.done, looks.all)} ${words.mayChange}`
            : isPart
              ? words.part
              : asked
                ? words.again
                : words.notNeeded}
        </p>
      </div>
    </section>
  );
}

/**
 * AI did not finish with some rows: it failed, or the bill has no look left. If AI help is missing, or the family stopped
 * the reading, that is said elsewhere, with a button of its own.
 */
export function LooksFailed({
  after,
  isExplained,
  hasPoints,
}: {
  after: AfterLooks;
  isExplained: boolean;
  hasPoints: boolean;
}) {
  const { heading, text, points, noPoints } = words.failed;
  if (!after.failed && (!after.open || isExplained)) return null;
  return (
    <Info heading={heading}>
      <p>
        {text} {hasPoints ? points : noPoints}
      </p>
      {after.canRetry && !isExplained && (
        <Button
          size="touch"
          variant="outline"
          className="border-input"
          onClick={check.tryAgain}
        >
          {checkScreen.tryAgain}
        </Button>
      )}
    </Info>
  );
}

/** The first of the points that can still change. They cannot be opened, marked or taken along. */
export function PossiblePoints({
  possible,
  checkBill,
}: {
  possible: Judged["possible"];
  checkBill: CheckBill;
}) {
  return (
    <section className="grid gap-3">
      <h2 className="text-xl font-bold">{words.possible}</h2>
      {possible.length ? (
        <ul className="grid gap-3">
          {/* F5 Q10: answered by the founder on 30 December 2026. */}
          {possible.slice(0, settings.firstLookPoints).map((finding) => (
            <li
              key={`${finding.key} ${finding.lineIds.join()}`}
              className="grid gap-2 rounded-lg border p-4"
            >
              <span className="justify-self-start rounded-md border border-dashed border-input px-2 font-semibold">
                {words.tag}
              </span>
              <h3 className="font-semibold wrap-anywhere">
                {titleOf(finding, checkBill)}
              </h3>
              <p className="wrap-anywhere">{sentencesOf(finding)[0]}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p>{words.noPossible}</p>
      )}
    </section>
  );
}

/** What could not be confirmed, one entry for each place. Checks that left out the same are named together. */
export function unconfirmedItems(unconfirmed: Unconfirmed[]) {
  const found = new Map<string, Set<string>>();
  for (const one of unconfirmed) {
    const sentence = sayUnconfirmed(one);
    found.set(
      sentence,
      (found.get(sentence) ?? new Set()).add(
        checkScreen.checkNames[one.checkId],
      ),
    );
  }
  return [...found].map(([sentence, checks]) => ({
    sentence,
    checks: [...checks].join(", "),
  }));
}

export function UnconfirmedList({
  items,
}: {
  items: ReturnType<typeof unconfirmedItems>;
}) {
  return (
    <>
      <p>{words.leftOut}</p>
      <ul className="grid gap-3 pt-2">
        {items.map(({ sentence, checks }) => (
          <li key={sentence} className="border-b pb-3">
            <p className="font-semibold">{checks}</p>
            <p>{sentence}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
