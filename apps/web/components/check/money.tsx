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
import { Row, shownAs } from "./overview";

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
            <Row
              strong
              label={
                bill.totals.gross ? (
                  <Term {...grossTotal} />
                ) : (
                  wording.firstLook.total
                )
              }
            >
              {shownAs(total, rupees)}
            </Row>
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
          <Row label={words.discount}>{shownAs(discount, less)}</Row>
        )}
        {tax && <Row label={words.tax}>{shownAs(tax, rupees)}</Row>}
        {roundOff && (
          <Row label={words.roundOff}>{shownAs(roundOff, rupees)}</Row>
        )}
        {net && net.value !== total?.value && (
          <Row strong label={words.net}>
            {shownAs(net, rupees)}
          </Row>
        )}
        {credited && (
          <Row
            label={
              <>
                <Term {...advance} /> {words.paid}
              </>
            }
          >
            {shownAs(credited, less)}
          </Row>
        )}
        {balance && (
          <Row strong label={refund ? words.refund : words.balance}>
            {shownAs(balance, (paise) => rupees(Math.abs(paise)))}
          </Row>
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
