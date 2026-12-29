"use client";

import { LoaderCircleIcon } from "lucide-react";
import {
  needsHelp,
  say,
  statusOf,
  wording,
  type PageRecord,
} from "@bill-check/core";
import { Button } from "@/components/ui/button";
import type { ReadingView } from "@/lib/check/reading";
import { Info } from "./info";
import { check } from "./use-check";

const words = wording.reading;

type Label = keyof typeof words.page;

/** Where one page is, in words. "Read" means that every row was seen. */
function labelOf(
  { bill, now }: ReadingView,
  page: PageRecord,
  number: number,
): Label {
  const status = statusOf(bill, page, number);
  // The family is being asked how to go on with it.
  if (now?.stage === "download" && status === "not_sent") return "waiting";
  if (status) return status === "read" ? "read" : "notRead";
  if (now?.stage === "help" && now.pages.includes(number)) return "helping";
  if (now?.stage === "signal" && now.pages.includes(number)) return "noSignal";
  if (now?.stage === "device" && now.page === number) return "reading";
  return needsHelp(bill, page, number) ? "needsHelp" : "waiting";
}

/** The step that is going on, in one line. It changes once a page, so a screen reader says no more than that. */
function statusLine({ bill, pages, now }: ReadingView) {
  if (now?.stage === "device") return say.readingPage(now.page, pages.length);
  if (now?.stage !== "help") return null;
  if (bill.deviceUnfit) return words.helps;
  const byPhone = pages.filter(
    (page, i) =>
      statusOf(bill, page, i + 1) === "read" &&
      !page.results.P2?.ok &&
      !page.results.O3?.ok,
  );
  return say.helpNeeded(byPhone.length, pages.length, now.pages.length);
}

/** How far the reading is: one line, what the family should know, and the state of each page. */
export function ReadingNow({ reading }: { reading: ReadingView }) {
  const { bill, pages, now, carriedOn } = reading;
  const labels = pages.map((page, i) => labelOf(reading, page, i + 1));
  const current = now?.stage === "device" ? now.page : 0;
  // Told together with the next page, so that the line changes only once.
  const lastRead =
    labels.findLastIndex((label, i) => label === "read" && i + 1 !== current) +
    1;
  const percent = now?.stage === "tools" ? Math.floor(now.share * 100) : 0;
  const line = statusLine(reading);

  return (
    <>
      <div>
        {/* Always here, because a screen reader only follows what was there before it changed. */}
        <p role="status" className="empty:sr-only">
          {line && lastRead > 0 && (
            <span className="sr-only">
              {say.page(lastRead)}: {words.page.read}.{" "}
            </span>
          )}
          {line}
        </p>
        {now?.stage === "device" && (
          <p>{now.longer ? words.longer : words.long}</p>
        )}
      </div>
      {now?.stage === "tools" && (
        <>
          <p>{say.gettingTools(percent)}</p>
          <div
            role="progressbar"
            aria-label={words.tools}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-2.5 overflow-hidden rounded-full border border-input"
          >
            <div
              className="h-full bg-primary forced-colors:bg-[CanvasText]"
              style={{ width: `${percent}%` }}
            />
          </div>
        </>
      )}
      {now?.stage === "download" && (
        <Info alert>
          <p>{words.download.text}</p>
        </Info>
      )}
      {now?.stage === "signal" && (
        <Info heading={words.signal.heading} alert>
          <p>{say.sentAgain(...now.pages)}</p>
        </Info>
      )}
      {carriedOn !== null && now?.stage === "device" && (
        <Info>
          <p>{say.carriedOn(carriedOn)}</p>
        </Info>
      )}
      {now?.stage === "help" && !bill.deviceUnfit && (
        <Info>
          <p>{say.helpingWith(...now.pages)}</p>
        </Info>
      )}
      <ul className="grid gap-2">
        {labels.map((label, i) => (
          <li
            key={i}
            className="flex min-h-12 items-center gap-3 rounded-lg border px-3 py-2"
          >
            <span className="flex-1">{say.page(i + 1)}</span>
            {(label === "reading" || label === "helping") && (
              <LoaderCircleIcon
                aria-hidden
                className="size-5 motion-safe:animate-spin"
              />
            )}
            <span>{words.page[label]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** What the family can do while the bill is read. Mostly nothing. */
export function readingActions({ now }: ReadingView) {
  if (now?.stage === "signal")
    return (
      <>
        <Button size="touch" onClick={check.tryAgain}>
          {words.signal.again}
        </Button>
        <Button size="touch" variant="outline" onClick={check.skipSignal}>
          {words.signal.without}
        </Button>
      </>
    );
  if (now?.stage === "download")
    return (
      <>
        <Button size="touch" onClick={() => check.chooseDownload(true)}>
          {words.download.agree}
        </Button>
        <Button
          size="touch"
          variant="outline"
          onClick={() => check.chooseDownload(false)}
        >
          {words.download.without}
        </Button>
      </>
    );
  if (now?.stage === "device" && now.longer)
    return (
      <Button size="touch" variant="outline" onClick={check.stopReading}>
        {words.stop}
      </Button>
    );
  return null;
}
