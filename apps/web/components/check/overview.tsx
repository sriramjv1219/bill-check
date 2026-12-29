"use client";

import type { ReactNode } from "react";
import {
  day,
  rupees,
  say,
  wording,
  type Bill,
  type Shown,
} from "@bill-check/core";
import { Button } from "@/components/ui/button";
import { check } from "./use-check";

const words = wording.firstLook;

/** A name or a label on the left, and what belongs to it on the right. */
export function Row({
  label,
  strong = false,
  children,
}: {
  label: ReactNode;
  strong?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`flex justify-between gap-4 ${strong ? "font-semibold" : ""}`}
    >
      <span className="min-w-0 wrap-anywhere">{label}</span>
      <span className="text-right tabular-nums">{children}</span>
    </div>
  );
}

/** A value that was read, and whether both readers saw the same. */
export const shownAs = <T,>(
  shown: Shown<T> | null,
  write: (value: T) => string,
) =>
  shown
    ? `${write(shown.value)}${shown.clear ? "" : `, ${words.notClear}`}`
    : words.notRead;

/** The hospital, the stay and the total. The family can change what was read wrong, but does not have to. */
export function Overview({ bill, still }: { bill: Bill; still: boolean }) {
  const { hospital, admitted, discharged, emptied, nights, total } = bill;
  const date = (field: "admitted" | "discharged") =>
    emptied.includes(field) ? words.leftEmpty : shownAs(bill[field], day);
  const stay = wording.stay;
  return (
    <section className="grid gap-3 rounded-lg border p-4">
      {hospital ? (
        <h2 className="text-xl font-bold wrap-anywhere">
          {shownAs(hospital, String)}
        </h2>
      ) : (
        <Row label={stay.hospital}>{words.notRead}</Row>
      )}
      {admitted?.clear && discharged?.clear ? (
        <p>{say.stay(day(admitted.value), day(discharged.value), nights)}</p>
      ) : (
        <>
          <Row label={stay.admitted}>{date("admitted")}</Row>
          <Row label={stay.discharged}>{date("discharged")}</Row>
        </>
      )}
      <Row label={words.total}>
        <strong>{shownAs(total, rupees)}</strong>
      </Row>
      {!still && (
        <Button
          size="touch"
          variant="outline"
          className="border-input"
          onClick={check.beginCorrection}
        >
          {words.change}
        </Button>
      )}
    </section>
  );
}
