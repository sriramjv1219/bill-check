"use client";

import { Fragment } from "react";
import {
  linesOf,
  quantity,
  rupees,
  say,
  statusOf,
  wording,
  type BillLine,
  type NoHelp,
  type PageStatus,
} from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import type { ReadingView } from "@/lib/check/reading";
import { Choose } from "./choose";
import { Info } from "./info";
import { Problems } from "./problems";
import { readingActions, ReadingNow } from "./reading-now";
import { Refusals } from "./refusals";
import { check, useCheck } from "./use-check";

const words = wording.firstLook;

/** Everything that was read. It stays while a page is read again. */
export function FirstLook({ reading }: { reading: ReadingView }) {
  const { bill, pages, now } = reading;
  const { problem } = useCheck();
  const all = pages.map((page, i) => ({
    number: i + 1,
    status: statusOf(bill, page, i + 1),
    lines: linesOf(page),
  }));
  const photos = pages.some(({ handledAs }) => handledAs === "photo");
  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={3}
      actions={
        problem ? (
          <Button size="touch" onClick={check.tryAgain}>
            {words.notChecked.again}
          </Button>
        ) : (
          now && readingActions(reading)
        )
      }
    >
      <Problems />
      <Refusals />
      {now ? (
        <ReadingNow reading={reading} />
      ) : (
        <NotChecked reading={reading} />
      )}
      <p>{photos ? words.photos : words.pdf}</p>
      {all.map(({ number, status, lines }) => (
        <section key={number} className="grid gap-2">
          <h2 className="text-xl font-bold">{say.page(number)}</h2>
          {status !== "read" && !lines.length && <p>{words.pageNotRead}</p>}
          <Lines lines={lines} />
        </section>
      ))}
    </Screen>
  );
}

/** Why something is missing, and what the family can do about it if they want to. */
function NotChecked({ reading: { bill, pages } }: { reading: ReadingView }) {
  const found = pages.map((page, i) => statusOf(bill, page, i + 1));
  const numbers = (...which: PageStatus[]) =>
    found.flatMap((status, i) => (which.includes(status!) ? [i + 1] : []));
  const stopped = numbers("stopped");
  const lost = numbers("failed", "partly", "not_sent", "skipped");
  if (!stopped.length && !lost.length) return null;
  const hasLines = (page: number) => linesOf(pages[page - 1]!).length > 0;
  const partly = lost.filter(hasLines);
  const unread = lost.filter((page) => !hasLines(page));
  const { noHelp } = bill;
  return (
    <Info heading={words.notChecked.heading}>
      {noHelp && <p>{reasonOf(noHelp)}</p>}
      {noHelp && canTryAgain(noHelp) && (
        <Button
          size="touch"
          variant="outline"
          className="border-input"
          onClick={check.tryAgain}
        >
          {words.notChecked.again}
        </Button>
      )}
      {stopped.length > 0 && (
        <>
          <p>{say.notRead(...stopped)}</p>
          <Button
            size="touch"
            variant="outline"
            className="border-input"
            onClick={check.readRest}
          >
            {words.notChecked.rest}
          </Button>
        </>
      )}
      {unread.length > 0 && <p>{say.couldNotRead(...unread)}</p>}
      {partly.length > 0 && <p>{say.partlyRead(...partly)}</p>}
      {lost.map((page) => (
        <Choose
          key={page}
          label={say.clearerPhoto(page)}
          accept="image/*"
          onChoose={(files) => check.retake(page, files)}
        />
      ))}
    </Info>
  );
}

function reasonOf({ code, from }: NoHelp) {
  if (code === "DAILY_LIMIT") return words.notChecked.day;
  if (code === "BUSY" || from === null) return words.notChecked.busy;
  const day = new Date(from).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
  });
  return say.monthLimit(day);
}

/** A limit ends at a known time. Before that, trying again gives the same answer. */
const canTryAgain = ({ code, from }: NoHelp) =>
  code === "BUSY" || (from !== null && Date.now() >= from);

function Lines({ lines }: { lines: BillLine[] }) {
  return (
    <ul className="grid gap-3">
      {lines.map((line, i) => (
        <Fragment key={i}>
          {line.section && line.section !== lines[i - 1]?.section && (
            <li className="pt-1 font-semibold wrap-anywhere">{line.section}</li>
          )}
          <li className="border-b pb-3">
            <div className="flex justify-between gap-4">
              <span className="min-w-0 wrap-anywhere">{line.text}</span>
              {line.amountPaise !== null && (
                <span className="tabular-nums">{rupees(line.amountPaise)}</span>
              )}
            </div>
            <Details line={line} />
          </li>
        </Fragment>
      ))}
    </ul>
  );
}

/** 2 × ₹12.00, not clear */
function Details({ line: { qtyMilli, ratePaise, clear } }: { line: BillLine }) {
  const parts = [
    qtyMilli !== null && quantity(qtyMilli),
    ratePaise !== null && rupees(ratePaise),
  ].filter(Boolean);
  const text = [parts.join(" × "), clear ? "" : words.notClear]
    .filter(Boolean)
    .join(", ");
  return text && <p className="text-muted-foreground tabular-nums">{text}</p>;
}
