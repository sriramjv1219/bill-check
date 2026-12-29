import { settings, statusOf } from "@bill-check/core";
import type { State } from "../check/check";

// One phone test: what is written down while it runs, and what that says next to the accepted pass marks. Only times,
// counts and what the phone says about itself are kept. Nothing of a bill is.

export type TestId =
  "camera" | "ten" | "twenty" | "away" | "slow" | "pdf" | "scan";

/** What is written down of the app at one moment. */
export type Look = {
  screen: State["screen"];
  /** The phone lost the check, and the app said so. */
  lost: boolean;
  files: number;
  /** Files are being opened and saved. */
  adding: boolean;
  pages: number;
  /** Pages with a result that is saved. */
  finished: number;
  /** Pages that show lines or totals. */
  read: number;
  /** The reading tools are being downloaded. */
  tools: boolean;
  /** Something is going on. */
  busy: boolean;
  photoPages: number;
  deviceMs: number;
  timeouts: number;
};

export type Event = { at: number } & (
  | { is: "opened"; look: Look }
  | { is: "screen"; look: Look }
  | { is: "files"; look: Look }
  | { is: "tools"; done: boolean }
  | { is: "adding"; done: boolean }
  | { is: "page"; ms: number; late: boolean }
  | { is: "finished"; count: number }
  | { is: "hidden" | "shown"; finished: number; busy: boolean }
  | { is: "result"; look: Look }
);

export type Run = {
  test: TestId;
  at: number;
  ended: number | null;
  madeUp: boolean;
  events: Event[];
  /** The longest time in which nothing on the screen changed, in milliseconds. */
  quiet: { tools: number; pages: number };
  /** The most memory that the browser told of, in bytes. Null if it tells nothing. */
  memory: number | null;
  battery: { from: number | null; to: number | null };
};

export const newRun = (test: TestId, at: number): Run => ({
  test,
  at,
  ended: null,
  madeUp: false,
  events: [],
  quiet: { tools: 0, pages: 0 },
  memory: null,
  battery: { from: null, to: null },
});

export function lookAt({
  screen,
  files,
  adding,
  reading,
  notice,
}: State): Look {
  const { bill, pages = [], now = null } = reading ?? {};
  return {
    screen,
    lost: notice === "closed" || notice === "notOpened",
    files: files.length,
    adding,
    pages: pages.length,
    finished: pages.filter(
      ({ results }) =>
        results.O1 || results.O3 || results.P1?.ok || results.P2?.ok,
    ).length,
    read: bill
      ? pages.filter((page, i) =>
          ["read", "partly"].includes(statusOf(bill, page, i + 1) ?? ""),
        ).length
      : 0,
    tools: now?.stage === "tools",
    busy: now !== null,
    photoPages: bill?.photoPages ?? 0,
    deviceMs: bill?.deviceMs ?? 0,
    timeouts: bill?.timeouts ?? 0,
  };
}

const isResult = ({ screen, busy }: Look) =>
  !busy && ["first_look", "nothing_read", "unreadable"].includes(screen);

/** What happened between two moments. The first moment after a page opened has none before it. */
export function changes(before: Look | null, now: Look, at: number): Event[] {
  if (now.screen === "opening") return [];
  if (!before || before.screen === "opening")
    return [{ at, is: "opened", look: now }];
  const found: Event[] = [];
  if (now.screen !== before.screen) found.push({ at, is: "screen", look: now });
  if (now.files !== before.files) found.push({ at, is: "files", look: now });
  if (now.adding !== before.adding)
    found.push({ at, is: "adding", done: !now.adding });
  if (now.tools !== before.tools)
    found.push({ at, is: "tools", done: !now.tools });
  // The time of a page is saved together with the count of pages. A new bill begins again at 0.
  if (now.photoPages > before.photoPages)
    found.push({
      at,
      is: "page",
      ms: Math.round(now.deviceMs - before.deviceMs),
      late: now.timeouts > before.timeouts,
    });
  if (now.finished !== before.finished)
    found.push({ at, is: "finished", count: now.finished });
  if (isResult(now) && !isResult(before))
    found.push({ at, is: "result", look: now });
  return found;
}

export function middle(all: number[]): number | null {
  if (!all.length) return null;
  const sorted = all.toSorted((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[half]!
    : (sorted[half - 1]! + sorted[half]!) / 2;
}

export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const minutes = (ms: number) =>
  `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`;
export const megabytes = (bytes: number | null) =>
  bytes === null ? "not told" : `${Math.round(bytes / 1e6)} MB`;

/** A pass mark. "passed" is null if the test did not get far enough to say. */
export type Mark = { id: string; text: string; passed: boolean | null };

/** The time of a page. "late" is a page that was stopped at the limit, so it would have taken longer. */
export type Timed = { ms: number; late: boolean };

/** The accepted marks for the time of a page: the middle one, and how many may be late. */
export function speedMarks(id: string, times: Timed[]): Mark[] {
  const half = middle(times.map(({ ms }) => ms));
  const limit = settings.pageLimitSeconds * 1000;
  const late = times.filter((one) => one.late || one.ms > limit);
  return [
    {
      id,
      text: `Middle page time at most 24 s: ${half === null ? "no page" : seconds(half)}`,
      passed: half === null ? null : half <= 24_000,
    },
    {
      id,
      text: `At most 1 page in 20 passes 45 s: ${late.length} of ${times.length}`,
      passed: times.length ? late.length * 20 <= times.length : null,
    },
  ];
}

/** Each time the app was out of sight while it read: how long, and how many pages were finished before and after. */
function timesAway(events: Event[]) {
  const away: { ms: number; before: number; after: number }[] = [];
  let left: { at: number; finished: number } | null = null;
  for (const event of events) {
    // After the result, nothing is going on that could be interrupted.
    if (event.is === "hidden" && event.busy) left ??= event;
    const finished =
      event.is === "shown"
        ? event.finished
        : event.is === "opened"
          ? event.look.finished
          : null;
    if (left && finished !== null) {
      away.push({
        ms: event.at - left.at,
        before: left.finished,
        after: finished,
      });
      left = null;
    }
  }
  return away;
}

/** What a run says, in short lines, and each pass mark that belongs to it. */
export function report(run: Run): { lines: string[]; marks: Mark[] } {
  const { test, events, quiet, memory, battery } = run;
  const opened = events.filter((event) => event.is === "opened");
  // The first one is Start, where every test begins.
  const reloads = Math.max(0, opened.length - 1);
  const lost = opened.some(({ look }) => look.lost);
  const times = events.flatMap((event) => (event.is === "page" ? [event] : []));
  const tapped = events.find(
    (event) => event.is === "screen" && event.look.screen === "reading",
  );
  const result = events.find((event) => event.is === "result");
  const total = tapped && result ? result.at - tapped.at : null;
  const isRead = result?.look.screen === "first_look";
  const looks = events.flatMap((event) =>
    "look" in event ? [event.look] : [],
  );
  const most = Math.max(0, ...looks.map(({ files }) => files));
  const last = looks.at(-1);
  const away = timesAway(events);
  const longest = away.toSorted((a, b) => b.ms - a.ms)[0];
  const tools = events.filter((event) => event.is === "tools");
  const from = tools.find(({ done }) => !done);
  const to = tools.find(({ done }) => done);

  const isPdf = test === "pdf" || test === "scan";
  const own = isPdf ? "a PDF that was chosen" : "photos";
  const lines = [
    `Pages: ${run.madeUp ? "made up and drawn by the phone" : own}`,
    `Times the page was opened again: ${reloads}${lost ? ", and the check was lost" : ""}`,
  ];
  if (isPdf) {
    const adding = events.filter((event) => event.is === "adding");
    const begun = adding.findLast(({ done }) => !done);
    const added = adding.findLast(({ done }) => done);
    if (begun && added && added.at >= begun.at)
      lines.push(`Opening and saving the PDF: ${seconds(added.at - begun.at)}`);
  }
  if (from && to)
    lines.push(`Getting the reading tools: ${seconds(to.at - from.at)}`);
  if (times.length)
    lines.push(
      `Time of each page: ${times.map(({ ms, late }) => (ms / 1000).toFixed(1) + (late ? " (stopped)" : "")).join(", ")} s`,
    );
  if (total !== null)
    lines.push(
      `From "Read my bill": ${total < 60_000 ? seconds(total) : minutes(total)}`,
    );
  if (result) {
    const { read, pages, photoPages } = result.look;
    lines.push(
      `Pages with something read: ${read} of ${pages}`,
      `Read as a photo: ${photoPages}, and stopped at ${settings.pageLimitSeconds} s: ${times.filter(({ late }) => late).length}`,
    );
  }
  if (times.length || from)
    lines.push(
      `Longest time with no change on the screen: ${seconds(quiet.tools)} while the tools arrive, ${seconds(quiet.pages)} while pages are read`,
    );
  if (away.length)
    lines.push(
      `Out of sight while reading: ${away.map(({ ms, before, after }) => `${minutes(ms)} (finished pages ${before}, then ${after})`).join("; ")}`,
    );
  // While 4 threads read, it tells nothing. So this is mostly from before and after.
  lines.push(
    `Most memory, as the browser tells it: ${megabytes(memory)}. It cannot tell it while photos are read`,
  );
  if (battery.from !== null && battery.to !== null)
    lines.push(`Battery: ${battery.from}% at the start, ${battery.to}% after`);

  const marks: Mark[] = [];
  if (test === "camera")
    marks.push(
      {
        id: "S35.2",
        text: `10 photos were added: ${most}`,
        passed: most >= 10,
      },
      {
        id: "S35.2",
        text: "All photos are still there after any reload",
        passed: most === 0 ? null : !lost && last!.files === most,
      },
    );
  if (test === "ten")
    marks.push(
      {
        id: "S35.3",
        text: `10 pages or more were read by the phone: ${times.length}`,
        passed: result ? times.length >= 10 : null,
      },
      {
        id: "S35.3",
        text: `The result appears within 10 minutes: ${total === null ? "no result" : isRead ? minutes(total) : "nothing could be read"}`,
        passed: total === null ? null : isRead && total <= 600_000,
      },
      ...speedMarks("S35.3", times),
    );
  if (test === "twenty")
    marks.push(
      {
        id: "S35.4",
        text: `20 pages were read by the phone: ${times.length}`,
        passed: result ? times.length >= 20 : null,
      },
      {
        id: "S35.4",
        text: "The page was never opened again",
        passed: result || reloads ? !reloads : null,
      },
    );
  if (test === "away")
    marks.push(
      {
        id: "S35.5",
        text: `Out of sight for 5 minutes while reading: ${longest ? minutes(longest.ms) : "never"}`,
        passed: longest ? longest.ms >= 300_000 : null,
      },
      {
        id: "S35.5",
        text: "No finished page is lost",
        // Only if a page was finished before, there was something to lose.
        passed: away.some(({ before }) => before > 0)
          ? !lost && away.every(({ before, after }) => after >= before)
          : null,
      },
    );
  if (test === "slow")
    marks.push({
      id: "S35.6",
      text: `Never more than 10 s without progress while the tools arrive: ${seconds(quiet.tools)}`,
      passed: to ? quiet.tools <= 10_000 : null,
    });
  return { lines, marks };
}
