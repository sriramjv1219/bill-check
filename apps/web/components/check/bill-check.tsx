"use client";

import type { ReactNode } from "react";
import {
  amountInQuestion,
  checkScreen as words,
  place,
  rupees,
  sayCheck,
  saySecondLook,
  secondLook,
  type AfterLooks,
  type Bill,
  type CheckBill,
  type Checked,
  type Finding,
  type Mark,
  type Unconfirmed,
} from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { markOf, sentencesOf, Tags, titleOf } from "./finding";
import { Held } from "./held";
import { Money } from "./money";
import { NotCheckedList, notCheckedItems } from "./not-checked-list";
import { Overview, Row } from "./overview";
import { LooksFailed, UnconfirmedList, unconfirmedItems } from "./second-look";
import { check } from "./use-check";

/** The rows of a grouped point that the sentence above does not speak of, or null. */
function restOf({ places, lineIds, cases }: Finding) {
  const rest = places.filter(
    (_, i) => !cases[0]!.lineIds.includes(lineIds[i]!),
  );
  return rest.length
    ? sayCheck.same(
        rest.length,
        rest.map(({ page, serial, at }) => place(page, serial, at)).join("; "),
      )
    : null;
}

/** A part that opens on a tap. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="rounded-lg border px-4">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">
        {title}
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

/** "Bill check": the points, what could not be checked, and the rest of the bill. */
export function BillCheck({
  bill,
  checkBill,
  checked: { findings, notRun },
  unconfirmed,
  photos,
  after,
  isExplained,
  marks,
  isHeld = false,
  problem,
  notRead,
  onOpen,
  onLines,
}: {
  bill: Bill;
  checkBill: CheckBill;
  checked: Checked;
  /** Possible points that rest on something that was not read for certain. */
  unconfirmed: Unconfirmed[];
  /** Whether all of the bill was read from photos, or some of it. */
  photos: "all" | "some" | null;
  /** How the second looks ended. Null for a bill that is only PDF text. */
  after: AfterLooks | null;
  /** Why AI did not finish is said in "notRead". */
  isExplained: boolean;
  marks: Record<string, Mark>;
  /** F4 S64.3: an added page is being read, so what would change the result cannot be tapped. */
  isHeld?: boolean;
  /** What went wrong, and what was not read, as on the first look. */
  problem: ReactNode;
  notRead: ReactNode;
  onOpen: (finding: Finding) => void;
  onLines: () => void;
}) {
  const part =
    checkBill.gapPages.length > 0 ||
    checkBill.unreadRows.length > 0 ||
    checkBill.repeatedPages ||
    checkBill.pageNumbersSkip ||
    !!after?.open;
  const not = notCheckedItems(notRun, checkBill);
  const open = unconfirmedItems(unconfirmed);
  // Q22: decided by the founder. Points about totals are never added, so there can be no amount to show.
  const amount = amountInQuestion(findings, checkBill.lines);
  const cards = (some: Finding[]) => (
    <ul className="grid gap-3">
      {some.map((finding) => (
        <li key={finding.key}>
          <button
            type="button"
            disabled={isHeld}
            onClick={() => onOpen(finding)}
            className="grid w-full cursor-pointer gap-2 rounded-lg border border-input p-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-60 forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-solid"
          >
            <Tags finding={finding} />
            <Row strong label={titleOf(finding, checkBill)}>
              {finding.atStakePaise !== 0 && rupees(finding.atStakePaise)}
            </Row>
            <span className="wrap-anywhere">{sentencesOf(finding)[0]}</span>
            {finding.cases.length > 1 && restOf(finding) && (
              <span className="wrap-anywhere">{restOf(finding)}</span>
            )}
            {markOf(marks, finding) && (
              <span className="font-semibold">
                {markOf(marks, finding) === "ask"
                  ? words.willAsk
                  : words.notPursuing}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <Screen
      heading={
        findings.length
          ? sayCheck.points(findings.length)
          : after?.failed
            ? secondLook.notFinished
            : part
              ? words.nonePart
              : words.none
      }
      selectOnLoad
      step={3}
    >
      {problem}
      <Held when={isHeld}>{notRead}</Held>
      {/* Then nothing at all was checked, which must not be folded away. */}
      {checkBill.repeatedPages && <p>{words.reasons.repeated_page}</p>}
      <Held when={isHeld}>
        {after && (
          <LooksFailed
            after={after}
            isExplained={isExplained}
            hasPoints={findings.length > 0}
          />
        )}
      </Held>
      {!findings.length && !after?.failed && <p>{words.notConfirm}</p>}
      <Overview bill={bill} still={isHeld} />
      {findings.length > 0 && (
        <>
          {amount > 0 && (
            <Row strong label={words.totalAtStake}>
              {rupees(amount)}
            </Row>
          )}
          {photos && (
            <p className="text-muted-foreground">
              {photos === "all"
                ? secondLook.fromPhotos
                : secondLook.someFromPhotos}
            </p>
          )}
          <section className="grid gap-3">
            <h2 className="text-xl font-bold">
              {sayCheck.top(Math.min(3, findings.length))}
            </h2>
            {cards(findings.slice(0, 3))}
          </section>
          {findings.length > 3 && (
            <section className="grid gap-3">
              <h2 className="text-xl font-bold">{words.others}</h2>
              {cards(findings.slice(3))}
            </section>
          )}
        </>
      )}
      <h2 className="text-xl font-bold">{words.more}</h2>
      {not.length > 0 && (
        <Fold title={sayCheck.notChecked(not.length)}>
          <NotCheckedList items={not} />
        </Fold>
      )}
      {open.length > 0 && (
        <Fold title={saySecondLook.notConfirmed(open.length)}>
          <UnconfirmedList items={open} />
        </Fold>
      )}
      <Money bill={bill} />
      <Button
        size="touch"
        variant="outline"
        className="border-input"
        onClick={onLines}
      >
        {words.seeLines}
      </Button>
      <Button
        size="touch"
        variant="outline"
        className="border-input"
        disabled={isHeld}
        onClick={() => void check.addMorePages()}
      >
        {words.addPages}
      </Button>
    </Screen>
  );
}
