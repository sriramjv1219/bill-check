import { firstPage, readPhotoPage, shown } from "@bill-check/core";
import { getTools } from "../readers/download";
import type { Seen } from "../readers/messages";
import { startReader, type Reader } from "../readers/readers";
import { watchMemory } from "./device";
import { drawPage, linesOf } from "./made-up-photo";

// S35.1: 5 made-up pages with 1 thread, then the same 5 with 4. The real readers, started as the app starts them.
// And the same pages read in each way that could be faster, to choose from. The app itself reads in the first way.

/** With several threads, and with both readers at once instead of one after the other. */
export type Way = { threads: 1 | 4; together: boolean };
export const ways: Way[] = [false, true].flatMap((together) =>
  ([1, 4] as const).map((threads) => ({ threads, together })),
);

export type SpeedPage = {
  /** Each reader, in milliseconds. */
  paddle: number;
  tesseract: number;
  /** From the beginning to the end of both. Missing in results from before there were several ways. */
  whole?: number;
  /** Lines whose amount both readers saw right. For a photo, whose amounts are not known: saw alike. */
  right: number;
  /** Null for a photo. */
  lines: number | null;
};
export type Speed = {
  at: number;
  threads: 1 | 4;
  /** Only when the ways are compared. */
  together?: boolean;
  /** Starting both readers. */
  start: number;
  pages: SpeedPage[];
  memory: number | null;
  /** A page took longer than the limit, so the test stopped there. */
  tooSlow: boolean;
  problem: string | null;
};

export const speedPages = 5;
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

export const nameOfWay = ({ threads, together }: Partial<Way>) =>
  `${threads} ${threads === 1 ? "thread" : "threads"}${together === undefined ? "" : together ? ", both readers at once" : ", one reader after the other"}`;

/** As the app does it: the first reader finds out how the page lies, and tells the second. */
async function readInTurn(paddle: Reader, tesseract: Reader, picture: Blob) {
  const begun = performance.now();
  const a = await inTime(paddle.read(picture));
  const between = performance.now();
  const b = await inTime(tesseract.read(picture, a.pose));
  const end = performance.now();
  return {
    a,
    b,
    paddle: between - begun,
    tesseract: end - between,
    whole: end - begun,
  };
}

/** The second reader takes the page as upright. If it was not, it reads once more. */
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

/** The app starts its own worker. For 4 threads, ours is given in its place. */
function startPaddle(threads: 1 | 4, tools: Record<string, ArrayBuffer>) {
  if (threads === 1) return startReader("paddle", tools);
  const usual = window.Worker;
  const worker = new Worker(new URL("./threads.worker.ts", import.meta.url), {
    type: "module",
  });
  try {
    window.Worker = function () {
      return worker;
    } as unknown as typeof Worker;
    return startReader("paddle", tools);
  } finally {
    window.Worker = usual;
  }
}

/** "photos" are the founder's own. Without them, the phone draws this many pages. */
export async function measureSpeed(
  { threads, together }: { threads: 1 | 4; together?: boolean },
  tell: (now: string) => void,
  photos: File[] | null = null,
  count = photos?.length ?? speedPages,
): Promise<Speed> {
  const result: Speed = {
    at: Date.now(),
    threads,
    ...(together !== undefined && { together }),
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
    const paddle = startPaddle(threads, tools);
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
    for (let page = 1; page <= count; page++) {
      tell(`${nameOfWay(result)}: page ${page} of ${count}`);
      const picture = photos?.[page - 1] ?? (await drawPage(page));
      const { a, b, ...times } = await (together ? readTogether : readInTurn)(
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
      if (photos) {
        result.pages.push({ ...times, right: seen.length, lines: null });
        continue;
      }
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
