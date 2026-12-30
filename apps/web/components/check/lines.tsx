"use client";

import { Fragment } from "react";
import {
  checkScreen,
  place,
  quantity,
  rupees,
  say,
  saySecondLook,
  secondLook,
  wording,
  type BillPage,
  type Line,
  type LineFigure,
  type Unread,
} from "@bill-check/core";
import { Explained } from "@/components/explained";
import { Button } from "@/components/ui/button";
import { Row } from "./overview";

const { lines: words, notRead, pageNotRead } = wording.firstLook;

const figures: Record<LineFigure, string> = {
  qty: words.quantity,
  rate: words.rate,
  amount: words.amount,
};

/** Every line, page by page, as it is printed. What could not be read is named in its place. */
export function Lines({
  pages,
  onCorrect,
}: {
  pages: BillPage[];
  /** Left out while the bill is still being read. */
  onCorrect?: (line: Line) => void;
}) {
  return (
    <section className="grid gap-4">
      <h2 className="text-xl font-bold">{words.heading}</h2>
      {pages.map((page) => (
        <section key={page.number} className="grid gap-2">
          <h3 className="text-lg font-bold">{say.page(page.number)}</h3>
          <Page page={page} onCorrect={onCorrect} />
        </section>
      ))}
    </section>
  );
}

function Page({
  page,
  onCorrect,
}: {
  page: BillPage;
  onCorrect?: (line: Line) => void;
}) {
  const { number, status, lines, unread, hasTotals, readTwice = [] } = page;
  if (!lines.length && !unread.length) {
    if (status !== "read") return <p>{pageNotRead}</p>;
    return hasTotals && <p>{say.totalsOnly(number)}</p>;
  }
  const missing = (after: number) =>
    [
      ...unread
        .filter((one) => one.after === after)
        .map((one) => sayMissing(one, lines[after - 1])),
      ...readTwice.filter((at) => at === after).map(() => secondLook.readTwice),
    ].map((sentence, i) => (
      <li key={`missing ${i}`} className="rounded-lg border bg-muted p-3">
        {sentence}
      </li>
    ));
  return (
    <ul className="grid gap-3">
      {missing(0)}
      {lines.map((line, i) => (
        <Fragment key={i}>
          {line.section && line.section !== lines[i - 1]?.section && (
            <li className="pt-1 font-semibold wrap-anywhere">{line.section}</li>
          )}
          <li className="border-b pb-3">
            <Row label={<Explained text={nameOf(line)} />}>
              {line.amountPaise === null ? notRead : rupees(line.amountPaise)}
            </Row>
            <div className="flex items-center justify-between gap-4">
              <Details line={line} />
              {onCorrect && (
                <Button
                  size="touch"
                  variant="ghost"
                  className="ml-auto underline underline-offset-4"
                  onClick={() => onCorrect(line)}
                >
                  {checkScreen.correctShort}
                  <span className="sr-only">
                    {" "}
                    {place(line.page, line.serial, line.place)}
                  </span>
                </Button>
              )}
            </div>
          </li>
          {missing(i + 1)}
        </Fragment>
      ))}
    </ul>
  );
}

/** 19. Syringe 10 ml. Without a printed number, only the name. */
const nameOf = ({ serial, text }: Line) =>
  serial === null ? text : `${serial}. ${text}`;

function sayMissing({ reason }: Unread, above?: Line) {
  const row = above?.serial ?? null;
  if (reason === "language")
    return row === null ? words.regionalHere : say.regionalAfter(row);
  return row === null ? words.unreadHere : say.unreadAfter(row);
}

/** 2 × ₹12.00. A figure on its own says what it is. */
function sumOf(qtyMilli: number | null, ratePaise: number | null) {
  if (qtyMilli !== null && ratePaise !== null)
    return `${quantity(qtyMilli)} × ${rupees(ratePaise)}`;
  if (qtyMilli !== null) return say.quantityOnly(quantity(qtyMilli));
  return ratePaise === null ? "" : say.rateOnly(rupees(ratePaise));
}

const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

/** What a sum changed is always said, with what stands on the paper as we read it. */
export const workedOutOf = (readAs: Line["readAs"] = {}) =>
  Object.entries(readAs).map(([name, read]) =>
    saySecondLook.workedOut(
      capital(figures[name as LineFigure]),
      read === null ? null : name === "qty" ? quantity(read) : rupees(read),
    ),
  );

/** 2 × ₹12.00, amount not clear */
function Details({
  line: { qtyMilli, ratePaise, notClear, corrected, readAs },
}: {
  line: Line;
}) {
  const text = [
    sumOf(qtyMilli, ratePaise),
    ...notClear.map((name) => say.notClear(figures[name])),
    corrected ? checkScreen.correctedByYou : "",
  ]
    .filter(Boolean)
    .join(", ");
  const changed = workedOutOf(readAs);
  return (
    (text || changed.length > 0) && (
      <div className="text-muted-foreground tabular-nums">
        {text && <p>{text}</p>}
        {changed.map((one) => (
          <p key={one}>{one}</p>
        ))}
      </div>
    )
  );
}
