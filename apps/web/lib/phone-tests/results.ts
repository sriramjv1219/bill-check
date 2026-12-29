import {
  megabytes,
  middle,
  report,
  seconds,
  speedMarks,
  type Mark,
  type Run,
} from "./run";
import { limit, type Speed } from "./speed";
import type { Results } from "./storage";
import { tests } from "./tests";

// The results as text, to be copied into a message.

const total = ({ paddle, tesseract }: Speed["pages"][number]) =>
  paddle + tesseract;

export function speedReport(speed: Speed): { lines: string[]; marks: Mark[] } {
  const { threads, pages, start, memory, tooSlow, problem } = speed;
  const lines = [`Starting the readers: ${seconds(start)}`];
  for (const [i, page] of pages.entries())
    lines.push(
      `Page ${i + 1}: ${seconds(total(page))} (${seconds(page.paddle)} and ${seconds(page.tesseract)}), ${page.right} of ${page.lines} amounts right`,
    );
  const half = middle(pages.map(total));
  if (half !== null) lines.push(`Middle page: ${seconds(half)}`);
  // Threads that wait for work cannot answer the browser, so it never tells the memory of all of them.
  lines.push(
    threads > 1 && memory === null
      ? "Most memory: a browser cannot tell it while threads are used"
      : `Most memory, as the browser tells it: ${megabytes(memory)}`,
  );
  if (problem) lines.push(`Problem: ${problem}`);
  const times = pages.map((page) => ({ ms: total(page), late: false }));
  // A page that never ended counts with the time that it was given.
  if (tooSlow) times.push({ ms: limit, late: true });
  // The app uses one thread, so only that counts against the marks.
  return { lines, marks: threads === 1 ? speedMarks("S35.1", times) : [] };
}

const said = { true: "PASSED", false: "NOT PASSED", null: "NOT TESTED" };
export const verdict = ({ passed }: Mark) => said[`${passed}`];

const section = (
  heading: string,
  { lines, marks }: { lines: string[]; marks: Mark[] },
) =>
  [
    `## ${heading}`,
    ...marks.map((mark) => `${verdict(mark)} ${mark.id}: ${mark.text}`),
    ...lines,
  ].join("\n");

const speedName = ({ threads }: Speed) =>
  `Speed, ${threads} ${threads === 1 ? "thread" : "threads"}`;
export const nameOf = (one: Run | Speed) =>
  "threads" in one ? speedName(one) : tests[one.test].name;

export const reportOf = (one: Run | Speed) =>
  "threads" in one ? speedReport(one) : report(one);

/** Everything that was measured, in the order in which it was done. */
export const all = ({ speed, done }: Results) =>
  [...speed, ...done].toSorted((a, b) => a.at - b.at);

export const asText = (results: Results, phone: string[]) =>
  [
    ["# Phone tests of Bill Check", ...phone].join("\n"),
    ...all(results).map((one) => section(nameOf(one), reportOf(one))),
  ].join("\n\n");
