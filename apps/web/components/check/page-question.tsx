"use client";

import {
  say,
  day,
  statusOf,
  wording,
  rupees,
  type Items,
  type OneBill,
  type PageQuestion as Question,
  type Place,
  paperWords,
} from "@bill-check/core";
import { openQuestion, pageProblems, sayPages } from "@bill-check/core/pages";
import type { ReactNode } from "react";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import type { ReadingView } from "@/lib/check/reading";
import { Choose } from "./choose";
import { PdfIcon, Small } from "./file-list";
import { Problems } from "./problems";
import { Reading } from "./reading";
import { Refusals } from "./refusals";
import { check, useCheck } from "./use-check";

// F4: one question about the pages at a time. Which one is open is worked out from what is saved, so it is the same
// after a reload. No question asks about a figure.

const text = pageProblems;

/** The small picture of a photo, or the mark of a PDF. */
function Thumb({ place }: { place: Place }) {
  const { files } = useCheck();
  const small = files.find((file) => file.place === place.file)?.small;
  return small ? <Small bytes={small} /> : <PdfIcon />;
}

/** Two pages beside each other, each with the button that chooses it. */
function Pair({
  pages,
  label,
  onChoose,
  numbers,
}: {
  pages: [Place, Place];
  /** Shown where nothing else tells the two apart. */
  numbers?: [number, number];
  label: (which: 0 | 1) => string;
  onChoose: (which: 0 | 1) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {([0, 1] as const).map((which) => (
        <Button
          key={which}
          size="touch"
          variant="outline"
          className="h-auto flex-col gap-2 border-input py-3 whitespace-normal"
          onClick={() => onChoose(which)}
        >
          <Thumb place={pages[which]} />
          {numbers && <span>{say.page(numbers[which])}</span>}
          {label(which)}
        </Button>
      ))}
    </div>
  );
}

function BillChoice({
  bill,
  onChoose,
}: {
  bill: OneBill;
  onChoose: () => void;
}) {
  const { hospital, date, totalPaise, numbers } = bill;
  const about = [
    date && day(date),
    totalPaise === null ? null : rupees(totalPaise),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <Button
      size="touch"
      variant="outline"
      className="h-auto flex-col items-start gap-0 border-input py-3 text-left whitespace-normal"
      onClick={onChoose}
    >
      {hospital && <span className="font-bold">{hospital}</span>}
      {about && <span>{about}</span>}
      <span>{sayPages.pageList(...numbers)}</span>
    </Button>
  );
}

/** "I do not have it", and the other second choices. */
function Other({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void | Promise<void>;
}) {
  return (
    <Button
      size="touch"
      variant="outline"
      className="border-input"
      onClick={() => void onClick()}
    >
      {label}
    </Button>
  );
}

const addPages = () => void check.addMorePages();

function Missing({
  question,
  reading: { bill, pages },
}: {
  question: Extract<Question, { ask: "missing" }>;
  reading: ReadingView;
}) {
  const { printedPages, of, before, after, rows, unreadPages } = question;
  // The numbers of the unread pages in the bill, and of those that the family stopped before.
  const unread = unreadPages.map(
    ({ file, at }) =>
      pages.findIndex((page) => page.file === file && page.at === at) + 1,
  );
  const stopped = unread.filter(
    (number) => statusOf(bill, pages[number - 1]!, number) === "stopped",
  );
  const several = printedPages.length > 1;
  let seen: string | null = null;
  const shown = before?.printed ?? after?.printed;
  if (rows) seen = sayPages.rowsGo(rows.last, rows.next);
  // Nobody tried to read these, so they are read before anything is said about them.
  else if (stopped.length) seen = say.notRead(...stopped);
  else if (unread.length && shown)
    seen = sayPages.billSaysUnread(shown, of, ...printedPages);
  else if (before?.printed && after?.printed)
    seen = sayPages.billSaysNext(before.printed, of, after.printed);
  else if (after?.printed)
    seen = sayPages.billSaysFirst(after.printed, of, ...printedPages);
  else if (before?.printed && of !== null)
    seen = sayPages.billSaysLast(before.printed, of);
  return (
    <Frame
      id={`missing ${printedPages.join()} ${before?.number}`}
      heading={
        rows
          ? sayPages.missingAfter(before!.number)
          : sayPages.seemsMissing(...printedPages)
      }
      actions={
        <>
          {stopped.length > 0 && (
            <Button size="touch" onClick={check.readRest}>
              {wording.firstLook.notChecked.rest}
            </Button>
          )}
          {/* A clearer photo takes the place of the unread page, so that it does not stay beside it. */}
          {!stopped.length &&
            unread.map((page, i) => (
              <Choose
                key={page}
                main={i === 0}
                label={say.clearerPhoto(page)}
                accept="image/*"
                onChoose={(files) => void check.retake(page, files)}
              />
            ))}
          <Button
            size="touch"
            variant={unread.length ? "outline" : "default"}
            className={unread.length ? "border-input" : ""}
            onClick={addPages}
          >
            {rows ? text.addThePage : sayPages.addPages(...printedPages)}
          </Button>
          <Other
            label={several ? text.noPages : text.noPage}
            onClick={() => check.answerPages({ ask: "missing" })}
          />
        </>
      }
    >
      {seen && <p>{seen}</p>}
      <p>{several ? text.canAddSeveral : text.canAdd}</p>
    </Frame>
  );
}

function Frame({
  id,
  heading,
  actions,
  children,
}: {
  id: string;
  heading: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Screen
      // The next question is another one, so its heading is read out again.
      key={id}
      heading={heading}
      selectOnLoad
      step={2}
      actions={actions}
    >
      <Problems />
      <Refusals />
      {children}
    </Screen>
  );
}

export function PageQuestion({
  reading,
  items,
}: {
  reading: ReadingView;
  items: Items | null;
}) {
  const question =
    items && !reading.now
      ? openQuestion(reading.bill, reading.pages, items)
      : null;
  // Nothing is open while the answer is taken and the bill is read on.
  if (!question) return <Reading reading={reading} />;
  switch (question.ask) {
    case "two_bills":
      return (
        <Frame
          id="two_bills"
          heading={text.twoBills}
          actions={
            <Other
              label={text.oneBill}
              onClick={() =>
                check.answerPages({ ask: "two_bills", choose: "one" })
              }
            />
          }
        >
          <div className="grid gap-3">
            {question.bills.map((bill, choose) => (
              <BillChoice
                key={choose}
                bill={bill}
                onChoose={() =>
                  void check.answerPages({ ask: "two_bills", choose })
                }
              />
            ))}
          </div>
          <p className="text-muted-foreground">{text.oneAtATime}</p>
        </Frame>
      );
    case "same_page": {
      const [first, second] = question.numbers;
      return (
        <Frame
          id={`same ${first} ${second}`}
          heading={sayPages.looksTheSame(first, second)}
          actions={
            <Other
              label={text.different}
              onClick={() =>
                check.answerPages({ ask: "same_page", keep: "both" })
              }
            />
          }
        >
          <p>{text.whichToKeep}</p>
          <Pair
            pages={question.pages}
            label={(which) => sayPages.keepPage(question.numbers[which])}
            onChoose={(keep) =>
              void check.answerPages({ ask: "same_page", keep })
            }
          />
        </Frame>
      );
    }
    case "missing":
      return <Missing question={question} reading={reading} />;
    case "order":
      return (
        <Frame id="order" heading={text.whichFirst}>
          <p>{text.noNumbers}</p>
          <Pair
            pages={question.pages}
            numbers={question.numbers}
            label={() => text.thisOne}
            onChoose={(first) =>
              void check.answerPages({ ask: "order", first })
            }
          />
        </Frame>
      );
    case "every_page":
      return (
        <Frame
          id="every_page"
          heading={text.everyPage}
          actions={
            <>
              <Button
                size="touch"
                onClick={() =>
                  void check.answerPages({ ask: "every_page", answer: "yes" })
                }
              >
                {text.yes}
              </Button>
              <Other label={text.no} onClick={addPages} />
              <Other
                label={text.notSure}
                onClick={() =>
                  check.answerPages({ ask: "every_page", answer: "not_sure" })
                }
              />
            </>
          }
        >
          <p>{text.totalHigher}</p>
        </Frame>
      );
    case "summary_bill":
      return (
        <Frame
          id="summary"
          heading={text.summaryHeading}
          actions={
            <>
              <Button size="touch" onClick={addPages}>
                {text.haveItemised}
              </Button>
              <Other
                label={text.without}
                onClick={() => check.answerPages({ ask: "summary_bill" })}
              />
            </>
          }
        >
          <p>{text.summary}</p>
          <p>{text.askForItemised}</p>
          {/* F6 S70.4: a summary bill offers the letter that asks for an itemised one. */}
          <Button
            size="touch"
            variant="outline"
            className="border-input"
            onClick={() => void check.openPaper("item")}
          >
            {paperWords.letter.request}
          </Button>
        </Frame>
      );
    case "not_bill":
      return (
        <Frame
          id={`not_bill ${question.number}`}
          heading={sayPages.notABill(question.number)}
          actions={
            <>
              <Button
                size="touch"
                onClick={() =>
                  void check.answerPages({ ask: "not_bill", remove: true })
                }
              >
                {sayPages.removePage(question.number)}
              </Button>
              <Other
                label={text.keepIt}
                onClick={() =>
                  check.answerPages({ ask: "not_bill", remove: false })
                }
              />
            </>
          }
        >
          <p>{text.notABill}</p>
          <Thumb place={question.page} />
        </Frame>
      );
  }
}
