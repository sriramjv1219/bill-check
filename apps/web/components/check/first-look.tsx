"use client";

import { useMemo, useState } from "react";
import {
  afterLooks,
  canCheck,
  isCounted,
  checkScreen,
  hasRows,
  judge,
  lookProgress,
  pdfPagesNotRead,
  rulesFile,
  say,
  secondLook,
  statusOf,
  toBill,
  wording,
  type Bill,
  type Items,
  type Line,
  type NoHelp,
  type PageStatus,
  paperLinks,
} from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import type { ReadingView } from "@/lib/check/reading";
import { BillCheck } from "./bill-check";
import { Choose } from "./choose";
import { Correct } from "./correct";
import { CorrectLine } from "./correct-line";
import { FindingScreen, markOf } from "./finding";
import { Held } from "./held";
import { Info } from "./info";
import { Lines } from "./lines";
import { Money } from "./money";
import { Overview } from "./overview";
import { Problems } from "./problems";
import { readingActions, ReadingNow } from "./reading-now";
import { Refusals } from "./refusals";
import { LookBox, LooksFailed, PossiblePoints } from "./second-look";
import { check, useCheck } from "./use-check";

const words = wording.firstLook;

/** Which screen of the result is open. "key" is that of a point, and "line" is "page.place". */
type Open =
  | { at: "result" }
  | { at: "lines" }
  | { at: "point"; key: string }
  | { at: "line"; line: string; from: Open };

/**
 * Everything that was read, and its check. It stays while a page is read again. A bill with photos stops at the first
 * look until the family goes on, because some rows can still be read again.
 */
export function FirstLook({
  reading,
  items,
}: {
  reading: ReadingView;
  /** Null for a moment after a reload. Then what depends on it is not shown yet. */
  items: Items | null;
}) {
  const { bill: record, pages, now } = reading;
  const { problem, correcting, busy } = useCheck();
  const bill = useMemo(
    () => items && toBill(record, pages, items),
    [record, pages, items],
  );
  const isReading = !!now && now.stage !== "looks";
  // F4 S64.3: an added page that is not read yet is left out, so the result of the others can stay.
  const isHalfRead =
    isReading &&
    pages.some(
      (page, i) => !page.added && statusOf(record, page, i + 1) === null,
    );
  // Null for a bill that cannot be checked, and while a page is being read, so that no point is shown from half a bill.
  const checked = useMemo(
    () =>
      !isHalfRead &&
      items &&
      canCheck(pages.filter((page, i) => isCounted(record, page, i + 1)))
        ? judge(record, pages, items)
        : null,
    [isHalfRead, record, pages, items],
  );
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
  // The first question goes out a moment after this is on the screen. Until then the rows still wait for it.
  const looks =
    now?.stage === "looks"
      ? now
      : busy && checked?.seen && !record.firstLookLeft
        ? lookProgress(record, pages, checked)
        : null;
  const after = checked?.seen ? afterLooks(record, pages, checked) : null;
  const isExplained =
    !!record.noHelp || pages.some(({ leftOut }) => leftOut === "stopped");
  const problems = (
    <>
      <Problems />
      <Refusals />
    </>
  );
  // F4 S64.3: an added page is read while the result stays. The screen without a result shows this itself.
  const progress = isReading && <ReadingNow reading={reading} />;
  const again = problem && (
    <Button size="touch" onClick={check.tryAgain}>
      {words.notChecked.again}
    </Button>
  );
  if (bill && checked && after && (looks || !record.firstLookLeft)) {
    const { asked, failed, open: isOpen } = after;
    const isPart = failed || isOpen || !!notCheckedOf(reading, bill);
    return (
      <Screen
        heading={
          looks || isPart || !asked ? words.heading : secondLook.finished
        }
        selectOnLoad
        step={3}
        actions={
          looks ? (
            again || <p className="text-muted-foreground">{secondLook.still}</p>
          ) : (
            <>
              {again}
              {/* F4 S64.3: while an added page is read, what would be refused cannot be tapped. */}
              {isReading && readingActions(reading)}
              <Button
                size="touch"
                variant={again ? "outline" : "default"}
                disabled={isReading}
                onClick={() => void check.leaveFirstLook()}
              >
                {secondLook.open}
              </Button>
              {/* F4 S64.1 */}
              <Button
                size="touch"
                variant="outline"
                className="border-input"
                disabled={isReading}
                onClick={() => void check.addMorePages()}
              >
                {checkScreen.addPages}
              </Button>
            </>
          )
        }
      >
        {progress}
        {problems}
        <LookBox looks={looks} isPart={isPart} asked={asked} />
        {!looks && (
          <Held when={isReading}>
            <NotChecked
              reading={reading}
              bill={bill}
              isOpen={isOpen || failed}
            />
            <LooksFailed
              after={after}
              isExplained={isExplained}
              hasPoints={checked.findings.length > 0}
            />
          </Held>
        )}
        <Overview bill={bill} still={!!looks || isReading} />
        <Money bill={bill} />
        {looks && (
          <PossiblePoints
            possible={checked.possible}
            checkBill={checked.checkBill}
          />
        )}
      </Screen>
    );
  }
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
        unconfirmed={checked.unconfirmed}
        photos={
          !checked.seen
            ? null
            : checked.seen.every(({ photo }) => photo)
              ? "all"
              : "some"
        }
        after={after}
        isExplained={isExplained}
        marks={record.marks ?? {}}
        isHeld={isReading}
        problem={
          <>
            {problems}
            {progress}
            {isReading && readingActions(reading)}
            {again}
          </>
        }
        notRead={
          <NotChecked
            reading={reading}
            bill={bill}
            isOpen={!!after && (after.open || after.failed)}
          />
        }
        onOpen={({ key }) => setOpen({ at: "point", key })}
        onLines={() => setOpen({ at: "lines" })}
      />
    );
  }
  const unreadPdf = pdfPagesNotRead(pages);
  const photos = pages.some(({ handledAs }) => handledAs === "photo");
  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={3}
      actions={
        again ||
        (now && readingActions(reading)) ||
        // F6 Q8: a bill that cannot be checked gets the request letter, and no other paper.
        (bill && !canCheck(pages) && (
          <Button size="touch" onClick={() => void check.openPaper("item")}>
            {paperLinks.request}
          </Button>
        ))
      }
    >
      {problems}
      {now ? (
        <ReadingNow reading={reading} />
      ) : (
        <NotChecked reading={reading} bill={bill} />
      )}
      {unreadPdf.length === 0
        ? // F5 Q15: answered by the founder on 30 December 2026. A photo bill comes here while it is read, or if it was begun before photos were checked.
          (!photos || (!now && !canCheck(pages))) && (
            <p>{photos ? words.photos : words.pdf}</p>
          )
        : // While the page is still being read as a picture, it is too early to say that it could not be.
          !now && <p>{say.pdfNotChecked(...unreadPdf)}</p>}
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

/** The pages that are missing in the result, or null if there are none. */
function notCheckedOf(
  { bill, pages }: ReadingView,
  /** Null for a moment after a reload. */
  shown: Bill | null,
) {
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
  return stopped.length || lost.length ? { stopped, lost } : null;
}

/** Why something is missing, and what the family can do about it if they want to. */
function NotChecked({
  reading,
  bill: shown,
  isOpen = false,
}: {
  reading: ReadingView;
  bill: Bill | null;
  /** Every page was read, but rows on them would have to be read again, or that failed. */
  isOpen?: boolean;
}) {
  const { bill, pages } = reading;
  const { noHelp } = bill;
  const missing = notCheckedOf(reading, shown);
  // F4 S61.2: a page that the family kept. It holds back nothing.
  const kept = pages.flatMap(({ keptAnyway }, i) =>
    keptAnyway ? [<p key={i}>{say.pageKept(i + 1)}</p>] : [],
  );
  if (!missing && !(isOpen && noHelp)) return kept;
  const { stopped, lost } = missing ?? { stopped: [], lost: [] };
  const hasLines = (page: number) => hasRows(pages[page - 1]!);
  const partly = lost.filter(hasLines);
  const unread = lost.filter((page) => !hasLines(page));
  return (
    <>
      {kept}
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
    </>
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
