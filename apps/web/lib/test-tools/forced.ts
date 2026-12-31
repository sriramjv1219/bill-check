import {
  ladderSettings,
  type ErrorCode,
  type Ink,
  type Look,
  type PageText,
} from "@bill-check/core";
import { check } from "../check/browser";
import { placesOf } from "../check/reading";
import { browserPhone } from "../readers/browser-phone";
import type { OpenPdf, SentPage } from "../readers/phone";
import type { ReaderName } from "../readers/readers";

// Makes the phone fail on purpose, and gives made-up readers, for the browser tests. A test sets window.forced before
// the page opens. Everything that is not set is the real thing.

/** "?" is any photo that is not named. Photos are known by their size in bytes. */
export type MadeUpReading = {
  paddle: PageText;
  tesseract: PageText;
  ink: Ink | null;
};
type Failure = "crash" | "hang" | "no start";

export type Forced = {
  /** READING_ROUTE, which is a setting in the data of the app. */
  route?: "device_first" | "ai_first";
  lacks?: "no_wasm" | "low_memory";
  saves?: "data_saver" | "slow_network";
  /** Made-up readers. They answer with these at once, or after some time. */
  readings?: Record<string, MadeUpReading>;
  readerTakes?: number | Record<ReaderName, number>;
  readers?: Partial<Record<ReaderName, Failure>>;
  /** Also with made-up readers, the real files are downloaded first. */
  download?: boolean;
  pdf?:
    | "no text"
    | "no answer"
    | "error"
    | "a row is missing"
    | "no columns"
    | "the rules crash";
  /** What the made-up server says instead of a page, to any request or for some pages of the bill. */
  say?: ErrorCode | Record<number, ErrorCode>;
  /** The same, only for cut-outs and second looks. */
  sayOfLooks?: ErrorCode;
  /** What becomes of each request for an allowance, one after the other. Null, and after the last: the real answer. */
  sayOfAllowance?: (ErrorCode | null)[];
  /** What becomes of each request to read, one after the other. "lost": no answer. Null, and after the last: the real one. */
  answers?: (ErrorCode | "lost" | "late" | null)[];
  /** What the made-up AI gets wrong, as packages/server/src/stand-in.ts reads it. */
  misreads?: {
    file?: string;
    page: number;
    line?: number;
    field: string;
    value: string | null;
    looks?: Look[];
  }[];
  secondReader?: "same" | "other";
  /** AI points at the wrong columns of a PDF. */
  pointsWrong?: boolean;
  /** The made-up AI does not know these pages, or knows them by another name. */
  file?: string;
  /** Everything that was asked of the phone, for the tests. */
  log?: string[];
};

declare global {
  interface Window {
    forced?: Forced;
  }
}

/** As packages/server/src/stand-in.ts reads it. */
type Label = Pick<Forced, "misreads" | "secondReader" | "pointsWrong"> & {
  file?: string;
  page?: number;
  half?: 1 | 2;
  say?: ErrorCode;
  parts?: SentPage["parts"];
};

const forced = () => window.forced ?? {};
const log = (line: string) => (window.forced ??= {}).log?.push(line);
const never = () => new Promise<never>(() => {});

const real = { ...browserPhone };

/** The number of the page in the bill, for "say". */
function numberOf({ file, at }: SentPage) {
  const places = placesOf(check.getState().files);
  return (
    places.findIndex((one) => one.file.place === file && one.at === at) + 1
  );
}

let sending: SentPage | undefined;

if (typeof window !== "undefined" && window.forced?.route)
  ladderSettings.route = window.forced.route;

Object.assign(browserPhone, {
  lacks: () => forced().lacks ?? real.lacks(),
  saves: () => forced().saves ?? real.saves(),
  haveTools: async () =>
    forced().readings && !forced().download ? true : real.haveTools(),
  getTools: async (...what) => {
    if (forced().readings && !forced().download) return {};
    return real.getTools(...what);
  },

  // A forced failure is tried once, not again with one thread.
  threads: () => (forced().readings || forced().readers ? 1 : real.threads()),

  startReader(name, tools, threads) {
    const { readings, readers } = forced();
    log(`start ${name}`);
    const failure = readers?.[name];
    const own = readings ? null : real.startReader(name, tools, threads);
    let stop: (error: Error) => void = () => {};
    const orStopped = <T>(job: Promise<T>) =>
      Promise.race([job, new Promise<never>((_, reject) => (stop = reject))]);
    return {
      ready:
        failure === "no start"
          ? orStopped(never())
          : (own?.ready ?? Promise.resolve()),
      reader: {
        stop() {
          log(`stop ${name}`);
          own?.reader.stop();
          stop(new Error("stopped"));
        },
        read(picture, pose) {
          log(`${name} ${picture.size}`);
          if (failure === "crash") return Promise.reject(new Error("crashed"));
          if (failure === "hang") return orStopped(never());
          if (own) return own.reader.read(picture, pose);
          return orStopped(
            (async () => {
              const { readerTakes: takes = 0 } = forced();
              const time = typeof takes === "number" ? takes : takes[name];
              await new Promise((done) => setTimeout(done, time));
              const found = readings![picture.size] ?? readings!["?"];
              if (!found) throw new Error("no made-up reading");
              return {
                ...found[name],
                pose: { turn: 0 as const, tilt: 0 },
                ...(found.ink && { ink: found.ink }),
              };
            })(),
          );
        },
      },
    };
  },

  async openPdf(...what) {
    const pdf = await real.openPdf(...what);
    const how = forced().pdf;
    if (!how) return pdf;
    return {
      ...pdf,
      async text(page) {
        if (how === "no answer") return never();
        if (how === "error") throw new Error("an error of pdf.js");
        const text = await pdf.text(page);
        if (how === "no text") return { ...text, words: [], real: false };
        if (how === "the rules crash")
          return {
            ...text,
            words: text.words.map((word) => ({
              ...word,
              get bold(): never {
                throw new Error("a mistake in the rules");
              },
            })),
          };
        if (how === "no columns")
          // The same words, one below the other.
          return {
            ...text,
            words: text.words.map((word, i) => ({
              ...word,
              left: 10,
              right: 10 + word.right - word.left,
              top: i / 10,
              bottom: i / 10 + 0.05,
            })),
          };
        const tops = [...new Set(text.words.map(({ top }) => top))];
        const row = tops[Math.floor(tops.length / 2)];
        return { ...text, words: text.words.filter(({ top }) => top !== row) };
      },
    } satisfies OpenPdf;
  },

  send(route, body, token, signal, about) {
    log(`send ${route}`);
    sending = about;
    try {
      return real.send(route, body, token, signal, about);
    } finally {
      sending = undefined;
    }
  },
} satisfies Partial<typeof browserPhone>);

/**
 * The next of a list of answers. A reload sets window.forced once more, so how many are used up is kept outside it.
 * change() in e2e/bills.ts begins again.
 */
function next<T>(name: "answers" | "sayOfAllowance", list: T[] = []) {
  if (!list.length) return undefined;
  const place = `forced ${name}`;
  const used = Number(sessionStorage.getItem(place));
  sessionStorage.setItem(place, String(used + 1));
  return list[used];
}

/** The label that tells the made-up server which made-up page it gets. */
const realFetch = window.fetch;
window.fetch = (address, options) => {
  if (typeof address !== "string" || !address.startsWith("/api/v1/"))
    return realFetch(address, options);
  const { say, sayOfLooks, sayOfAllowance, answers, file } = forced();
  const { misreads, secondReader, pointsWrong } = forced();
  const label: Label = { misreads, secondReader, pointsWrong };
  const { look } = JSON.parse(String(options?.body ?? "{}")) as { look?: Look };
  if (sending) {
    const { file: place, at } = sending;
    const { files } = check.getState();
    label.file = file ?? files.find((one) => one.place === place)?.name;
    label.page = at;
    label.half = sending.half;
    label.parts = sending.parts;
    if (typeof say === "object") label.say = say[numberOf(sending)];
  }
  if (typeof say === "string") label.say = say;
  if (sayOfLooks && (look === "check" || look === "again"))
    label.say = sayOfLooks;
  const refused =
    address.endsWith("/allowance") && next("sayOfAllowance", sayOfAllowance);
  if (refused) label.say = refused;
  const answer = look && next("answers", answers);
  if (answer === "late") return never();
  if (answer && answer !== "lost") label.say = answer;
  const reply = realFetch(address, {
    ...options,
    headers: { ...options?.headers, "x-made-up": JSON.stringify(label) },
  });
  // The app never sends a bad request, so the test planned something that cannot be. "weberror" makes it fail.
  void reply.then(
    ({ status }) => {
      if (status === 400 && !label.say)
        reportError(
          new Error("The made-up server says: a mistake of the test"),
        );
    },
    () => {},
  );
  // It has reached the server, and only its answer is lost.
  return answer === "lost"
    ? reply.then(() => Promise.reject(new TypeError("no connection")))
    : reply;
};
