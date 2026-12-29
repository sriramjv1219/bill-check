import { firstPage, readPhotoPage, shown } from "@bill-check/core";
import { getTools } from "../readers/download";
import type { Seen } from "../readers/messages";
import { startReader, type Reader } from "../readers/readers";
import { watchMemory } from "./device";
import { drawPage, linesOf } from "./made-up-photo";

// S35.1: 5 made-up pages with 1 thread, then the same 5 with 4. The real readers, both at once, as the app reads.

export type SpeedPage = {
  /** Each reader, in milliseconds. */
  paddle: number;
  tesseract: number;
  /** From the beginning to the end of both. Missing in the first results, when one reader followed the other. */
  whole?: number;
  /** Lines whose amount both readers saw right. */
  right: number;
  /** Null in older results, for a photo whose amounts were not known. */
  lines: number | null;
};
export type Speed = {
  at: number;
  threads: 1 | 4;
  /** Both readers at once, as the app does since 29 December 2026. Not so in older results. */
  together?: boolean;
  /** Starting both readers. */
  start: number;
  pages: SpeedPage[];
  memory: number | null;
  /** A page took longer than the limit, so the test stopped there. */
  tooSlow: boolean;
  problem: string | null;
};

const speedPages = 5;
/** Far more than the 45 seconds of the app, so that a slow phone still gives a figure. */
export const limit = 180_000;
class TooSlow extends Error {}

const inTime = <T>(job: Promise<T>) => {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    job,
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new TooSlow("It took longer than 3 minutes.")),
        limit,
      );
    }),
  ]).finally(() => clearTimeout(timer));
};

/** As the app does it: the second reader takes the page as upright, and reads once more if it was not. */
async function readTogether(paddle: Reader, tesseract: Reader, picture: Blob) {
  const begun = performance.now();
  const timed = async (job: Promise<Seen>) => {
    const seen = await inTime(job);
    return { seen, ms: performance.now() - begun };
  };
  const [a, early] = await Promise.all([
    timed(paddle.read(picture)),
    timed(tesseract.read(picture)),
  ]);
  const b = a.seen.pose.turn
    ? await timed(tesseract.read(picture, a.seen.pose))
    : early;
  return {
    a: a.seen,
    b: b.seen,
    paddle: a.ms,
    tesseract: b.ms,
    whole: Math.max(a.ms, b.ms),
  };
}

export async function measureSpeed(
  threads: 1 | 4,
  tell: (now: string) => void,
): Promise<Speed> {
  const result: Speed = {
    at: Date.now(),
    threads,
    together: true,
    start: 0,
    pages: [],
    memory: null,
    tooSlow: false,
    problem: null,
  };
  if (threads > 1 && !crossOriginIsolated)
    return { ...result, problem: "This browser does not allow threads here." };
  const stops: (() => void)[] = [];
  try {
    tell("Getting the reading tools");
    const tools = await getTools(
      (share) => tell(`Getting the reading tools: ${Math.floor(share * 100)}%`),
      new AbortController().signal,
      true,
    );
    tell("Starting the readers");
    const begun = performance.now();
    const paddle = startReader("paddle", tools, threads);
    stops.push(paddle.reader.stop);
    const tesseract = startReader("tesseract", tools);
    stops.push(tesseract.reader.stop);
    await inTime(Promise.all([paddle.ready, tesseract.ready]));
    result.start = performance.now() - begun;
    stops.push(
      watchMemory((bytes) => {
        result.memory = Math.max(result.memory ?? 0, bytes);
      }),
    );
    for (let page = 1; page <= speedPages; page++) {
      tell(
        `${threads} ${threads === 1 ? "thread" : "threads"}: page ${page} of ${speedPages}`,
      );
      const picture = await drawPage(page);
      const { a, b, ...times } = await readTogether(
        paddle.reader,
        tesseract.reader,
        picture,
      );
      const { rows } = readPhotoPage(
        { paddle: a, tesseract: b },
        b.ink ?? null,
        firstPage,
      );
      const seen = rows
        .filter(({ clear }) => clear.includes("amount"))
        .map(({ numbers }) => shown(numbers.amount));
      const lines = linesOf(page);
      result.pages.push({
        ...times,
        right: lines.filter(({ amountPaise }) => {
          const at = seen.indexOf(amountPaise);
          if (at >= 0) seen.splice(at, 1);
          return at >= 0;
        }).length,
        lines: lines.length,
      });
    }
  } catch (error) {
    result.tooSlow = error instanceof TooSlow;
    result.problem =
      error instanceof Error && error.message
        ? error.message
        : "The readers did not start, or stopped.";
  } finally {
    for (const stop of stops) stop();
  }
  return result;
}
