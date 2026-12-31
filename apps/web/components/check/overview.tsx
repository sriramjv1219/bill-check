"use client";

import type { ReactNode } from "react";
import {
  day,
  rupees,
  say,
  saySecondLook,
  secondLook,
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

/** An amount of the bill. If a sum changed it, that is said, with what we read. */
export function Amount({
  label,
  strong,
  shown,
  write = rupees,
}: {
  label: ReactNode;
  strong?: boolean;
  shown: Shown<number> | null;
  write?: (paise: number) => string;
}) {
  const { readAs } = shown ?? {};
  return (
    <div>
      <Row label={label} strong={strong}>
        {shownAs(shown, write)}
      </Row>
      {readAs !== undefined && (
        <p className="text-muted-foreground">
          {`${secondLook.workedOut}. ${saySecondLook.weRead(
            readAs === null ? null : write(readAs),
          )}`}
        </p>
      )}
    </div>
  );
}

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
      <Amount strong label={words.total} shown={total} />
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
