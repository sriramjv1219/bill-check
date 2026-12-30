"use client";

import { useMemo, useState } from "react";
import {
  canCheck,
  checkScreen,
  hasRows,
  pdfPagesNotRead,
  rulesFile,
  runChecks,
  toCheckBill,
  say,
  statusOf,
  toBill,
  wording,
  type Bill,
  type Items,
  type Line,
  type NoHelp,
  type PageStatus,
} from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import type { ReadingView } from "@/lib/check/reading";
import { BillCheck } from "./bill-check";
import { Choose } from "./choose";
import { Correct } from "./correct";
import { CorrectLine } from "./correct-line";
import { FindingScreen, markOf } from "./finding";
import { Info } from "./info";
import { Lines } from "./lines";
import { Money } from "./money";
import { Overview } from "./overview";
import { Problems } from "./problems";
import { readingActions, ReadingNow } from "./reading-now";
import { Refusals } from "./refusals";
import { check, useCheck } from "./use-check";

const words = wording.firstLook;

/** Which screen of the result is open. "key" is that of a point, and "line" is "page.place". */
type Open =
  | { at: "result" }
  | { at: "lines" }
  | { at: "point"; key: string }
  | { at: "line"; line: string; from: Open };

/** Everything that was read, and for a bill from a PDF, its check. It stays while a page is read again. */
export function FirstLook({
  reading,
  items,
}: {
  reading: ReadingView;
  /** Null for a moment after a reload. Then what depends on it is not shown yet. */
  items: Items | null;
}) {
  const { bill: record, pages, now } = reading;
  const { problem, correcting } = useCheck();
  const bill = useMemo(
    () => items && toBill(record, pages, items),
    [record, pages, items],
  );
  // Null for a bill with a photo page, and while anything is being read, so that no point is shown from half a bill.
  const checked = useMemo(() => {
    const checkBill =
      !now && items && canCheck(pages) && toCheckBill(record, pages, items);
    return checkBill ? { checkBill, ...runChecks(checkBill) } : null;
  }, [now, record, pages, items]);
  const [open, setOpen] = useState<Open>({ at: "result" });
  const result = () => setOpen({ at: "result" });
  if (bill && correcting) return <Correct bill={bill} />;
  const correct = (line: string, from: Open) =>
    setOpen({ at: "line", line, from });
  const onCorrect = now
    ? undefined
    : (line: Line) => correct(`${line.page}.${line.place}`, open);
  if (bill && !now && open.at === "line") {
    const [page, at] = open.line.split(".").map(Number);
    const line = bill.pages[page! - 1]?.lines[at! - 1];
    if (line)
      return (
        <CorrectLine
          line={line}
          page={pages[page! - 1]!}
          checkable={canCheck(pages)}
          onDone={() => setOpen(open.from)}
        />
      );
  }
  if (bill && !now && open.at === "lines")
    return (
      <Screen
        heading={words.lines.heading}
        selectOnLoad
        step={3}
        onBack={result}
        actions={
          <Button size="touch" onClick={result}>
            {checkScreen.backToCheck}
          </Button>
        }
      >
        <Problems />
        <p>{checkScreen.linesNote}</p>
        <Lines pages={bill.pages} onCorrect={onCorrect} />
      </Screen>
    );
  if (bill && checked) {
    // A point that no longer holds is gone, and the list is shown.
    const finding =
      open.at === "point" &&
      checked.findings.find(({ key }) => key === open.key);
    if (finding)
      return (
        <FindingScreen
          finding={finding}
          bill={checked.checkBill}
          version={rulesFile.version}
          mark={markOf(record.marks ?? {}, finding)}
          onBack={result}
          onCorrect={({ page, at }) => correct(`${page}.${at}`, open)}
        />
      );
    return (
      <BillCheck
        bill={bill}
        checkBill={checked.checkBill}
        checked={checked}
        marks={record.marks ?? {}}
        problem={
          <>
            <Problems />
            <Refusals />
            {problem && (
              <Button size="touch" onClick={check.tryAgain}>
                {words.notChecked.again}
              </Button>
            )}
          </>
        }
        notRead={<NotChecked reading={reading} bill={bill} />}
        onOpen={({ key }) => setOpen({ at: "point", key })}
        onLines={() => setOpen({ at: "lines" })}
      />
    );
  }
  const unreadPdf = pdfPagesNotRead(pages);
  const photos = pages.some(({ handledAs }) => handledAs === "photo");
  const mixed = pages.some(({ handledAs }) => handledAs === "pdf");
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
        <NotChecked reading={reading} bill={bill} />
      )}
      {unreadPdf.length === 0 ? (
        <p>{photos ? (mixed ? words.mixed : words.photos) : words.pdf}</p>
      ) : (
        // While the page is still being read as a picture, it is too early to say that it could not be.
        !now && <p>{say.pdfNotChecked(...unreadPdf)}</p>
      )}
      {bill && (
        <>
          <Overview bill={bill} still={!!now} />
          <Money bill={bill} />
          <Lines pages={bill.pages} onCorrect={onCorrect} />
        </>
      )}
    </Screen>
  );
}

/** Why something is missing, and what the family can do about it if they want to. */
function NotChecked({
  reading: { bill, pages },
  bill: shown,
}: {
  reading: ReadingView;
  /** Null for a moment after a reload. */
  bill: Bill | null;
}) {
  const found = pages.map((page, i) => statusOf(bill, page, i + 1));
  const numbers = (...which: PageStatus[]) =>
    found.flatMap((status, i) => (which.includes(status!) ? [i + 1] : []));
  const stopped = numbers("stopped");
  // A clearer photo does not help with a line in a regional language. It is named in its place in the list.
  const onlyRegional = (number: number) => {
    const { status, unread = [] } = shown?.pages[number - 1] ?? {};
    return (
      status === "partly" &&
      !!pages[number - 1]!.results.O1?.ok &&
      unread.length > 0 &&
      unread.every(({ reason }) => reason === "language")
    );
  };
  const lost = numbers("failed", "partly", "not_sent", "skipped").filter(
    (number) => !onlyRegional(number),
  );
  if (!stopped.length && !lost.length) return null;
  const hasLines = (page: number) => hasRows(pages[page - 1]!);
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
