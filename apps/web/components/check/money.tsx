"use client";

import {
  rupees,
  say,
  toBreakdown,
  wording,
  type Bill,
  type Category,
} from "@bill-check/core";
import { Term } from "@/components/term";
import { Amount, Row } from "./overview";

const words = wording.firstLook.money;
const { advance, consumables, grossTotal } = wording.terms;

/** What is taken off is shown with a minus, however the bill prints it. */
const less = (paise: number) => rupees(-Math.abs(paise));

/** Where the money went: the groups from the largest to the smallest, up to the printed total and what follows it. */
export function Money({ bill }: { bill: Bill }) {
  const { groups, linesPaise, total, gapPaise, discountInLines, after } =
    toBreakdown(bill);
  const { discount, tax, roundOff, net, credited, balance } = after;
  const allRead = bill.pages.every(({ status }) => status === "read");
  const refund = !!balance && balance.value < 0;
  return (
    <section className="grid gap-3">
      <h2 className="text-xl font-bold">{words.heading}</h2>
      {groups.length > 0 && (
        <ul className="grid gap-3">
          {groups.map(({ category, paise, percent }) => (
            <li key={category} className="grid gap-1">
              <Row label={<Group category={category} />}>{rupees(paise)}</Row>
              {/* The amount says the same. */}
              <div aria-hidden className="h-2 rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary forced-colors:bg-[CanvasText]"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-2 border-t pt-3">
        {total ? (
          <>
            {gapPaise! > 0 && (
              <Row label={words.notItemised}>{rupees(gapPaise!)}</Row>
            )}
            {gapPaise! < 0 && <p>{say.more(rupees(-gapPaise!))}</p>}
            <Amount
              strong
              label={
                bill.totals.gross ? (
                  <Term {...grossTotal} />
                ) : (
                  wording.firstLook.total
                )
              }
              shown={total}
            />
          </>
        ) : (
          <>
            <Row strong label={words.linesTotal}>
              {rupees(linesPaise)}
            </Row>
            {!allRead && (
              <p className="text-muted-foreground">{words.totalNotRead}</p>
            )}
            {discountInLines && (
              <p className="text-muted-foreground">{words.discountInLines}</p>
            )}
          </>
        )}
        {discount && (
          <Amount label={words.discount} shown={discount} write={less} />
        )}
        {tax && <Amount label={words.tax} shown={tax} />}
        {roundOff && <Amount label={words.roundOff} shown={roundOff} />}
        {net && net.value !== total?.value && (
          <Amount strong label={words.net} shown={net} />
        )}
        {credited && (
          <Amount
            label={
              <>
                <Term {...advance} /> {words.paid}
              </>
            }
            shown={credited}
            write={less}
          />
        )}
        {balance && (
          <Amount
            strong
            label={refund ? words.refund : words.balance}
            shown={balance}
            write={(paise) => rupees(Math.abs(paise))}
          />
        )}
      </div>
    </section>
  );
}

const Group = ({ category }: { category: Category }) =>
  category === "consumables" ? (
    <Term {...consumables} />
  ) : (
    words.categories[category]
  );
