import type { ErrorCode, PageText } from "@bill-check/core";
import { pageOf, type Cells } from "@bill-check/core/made-up-page";
import { NeedsPassword } from "../check/pdf";
import { NoTools } from "./download";
import type { Phone, SentPage } from "./phone";
import type { PdfText } from "./pdf-text";
import type { ReaderName } from "./readers";

// Stands in for the phone in unit tests. What it reads is decided by the text of the made-up photo or PDF, and how
// long that takes by the test. Its clock is the one of the test.

const headings: Cells = {
  no: "#",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};

/** A page with these row numbers, as each reader sees it. Every row costs 2 x its number. */
export const pageWithRows = (from: number, to: number): PageText =>
  pageOf([
    headings,
    ...(from === 1 ? ["CONSUMABLES"] : []),
    ...Array.from({ length: to - from + 1 }, (_, i): Cells => {
      const no = from + i;
      return {
        no: String(no),
        name: `Gauze Swab ${String.fromCharCode(64 + no)}`,
        qty: "2",
        rate: `${no}.00`,
        amount: `${2 * no}.00`,
      };
    }),
  ]);

type Answer = PageText | "crash" | "hang";
type Request = {
  route: string;
  body: Record<string, unknown>;
  token: string | null;
  about?: SentPage;
};

/** What the made-up phone and server do. A test changes what it needs. */
export type Plan = {
  /** How long one reader needs for one page, in milliseconds. */
  readerTakes: number | ((reader: ReaderName) => number);
  /** What a reader sees on the picture with this text. */
  sees: (reader: ReaderName, picture: string, time: number) => Answer;
  starts: (reader: ReaderName, threads: number) => "ready" | "crash" | "hang";
  /** Null: all reader files are here already. */
  download: null | "works" | "hang" | "load_failed" | "slow_network";
  threads: number;
  /** How the first reader finds the picture with this text to lie. */
  turn: (picture: string) => 0 | 90 | 180 | 270;
  lacks: ReturnType<Phone["lacks"]>;
  saves: ReturnType<Phone["saves"]>;
  online: boolean;
  /** The text of a PDF page. */
  text: (
    pdf: string,
    page: number,
  ) => Partial<PdfText> | "crash" | "hang" | null;
  /** The server's answer to a request: its JSON, an error code, or no answer. */
  replies: (
    request: Request,
    time: number,
  ) =>
    | Record<string, unknown>
    | ErrorCode
    | { code: ErrorCode; retryAfterSeconds: number }
    | "hang"
    | "lost";
  /** How large a picture is that is made for sending. */
  sendSize: (height: number) => number;
};

/** A page as AI gives it, with these row numbers. */
export const aiPage = (from: number, to: number, more = {}) => ({
  isBill: true,
  printedPage: null,
  printedPages: null,
  header: null,
  billNumber: null,
  pdfCheck: null,
  rows: Array.from({ length: to - from + 1 }, (_, i) => ({
    section: "CONSUMABLES",
    serial: from + i,
    text: `Gauze Swab ${String.fromCharCode(64 + from + i)}`,
    from: null,
    to: null,
    qty: "2",
    unit: null,
    rate: `${from + i}.00`,
    mrp: null,
    amount: `${2 * (from + i)}.00`,
    discount: null,
    tax: null,
    top: null,
    bottom: null,
  })),
  subtotals: [],
  discountPercent: null,
  totals: {},
  receipts: [],
  unread: [],
  ...more,
});

export const wait = (milliseconds: number) =>
  new Promise((done) => setTimeout(done, milliseconds));
const never = () => new Promise<never>(() => {});

export function madeUpPhone(changes: Partial<Plan> = {}) {
  const plan: Plan = {
    readerTakes: 0,
    sees: () => pageWithRows(1, 3),
    starts: () => "ready",
    download: null,
    threads: 1,
    turn: () => 0,
    lacks: null,
    saves: null,
    online: true,
    text: () => ({ real: true, ...pageWithRows(1, 3) }),
    replies: ({ route, body }) => {
      if (route === "sessions") return { token: "t1", expiresAt: "" };
      if (route === "allowance") {
        const pages = body.totalPages as number;
        return { pages, extraLooks: pages * 2, secondReader: "same" };
      }
      return { page: aiPage(1, 3), ai: { slot: "first", tag: "a" } };
    },
    sendSize: () => 10,
    ...changes,
  };
  /** Everything that was done, in order. */
  const log: string[] = [];
  const sent: Request[] = [];
  const times: Record<string, number> = {};
  const count = (what: string) => (times[what] = (times[what] ?? 0) + 1);
  /** What is running now, so a test can see that all of it was stopped. */
  const running = new Set<string>();
  let awake = 0;

  const phone: Phone = {
    now: () => Date.now(),
    wait,
    lacks: () => plan.lacks,
    saves: () => plan.saves,
    haveTools: async () => plan.download === null,

    async getTools(progress, signal, agreed) {
      if (plan.download === null) return {};
      if (plan.download === "slow_network" && !agreed)
        throw new NoTools("slow_network");
      log.push("download");
      running.add("download");
      const stopped = new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => {
          running.delete("download");
          reject(signal.reason);
        }),
      );
      stopped.catch(() => {});
      progress(0.6);
      if (plan.download === "hang") return stopped;
      await wait(1000);
      running.delete("download");
      signal.throwIfAborted();
      if (plan.download === "load_failed") throw new NoTools("load_failed");
      progress(1);
      plan.download = null;
      return {};
    },

    threads: () => plan.threads,

    startReader(name, _, threads) {
      log.push(`start ${name}${threads > 1 ? ` x${threads}` : ""}`);
      running.add(name);
      let fail: (error: Error) => void = () => {};
      const orStopped = <T>(job: Promise<T>) =>
        Promise.race([job, new Promise<never>((_, reject) => (fail = reject))]);
      const how = plan.starts(name, threads);
      const ready =
        how === "ready"
          ? Promise.resolve()
          : how === "crash"
            ? Promise.reject(new Error("did not start"))
            : orStopped(never());
      return {
        ready,
        reader: {
          stop() {
            if (running.delete(name)) log.push(`stop ${name}`);
            fail(new Error("stopped"));
          },
          read: (picture, pose) =>
            orStopped(
              (async () => {
                const text = (await picture.text()).replace(/[^ -~]/g, "");
                log.push(
                  `${name} ${text}${pose?.turn ? ` turned ${pose.turn}` : ""}`,
                );
                const answer = plan.sees(name, text, count(`${name} ${text}`));
                if (answer === "hang") return never();
                const { readerTakes: takes } = plan;
                await wait(typeof takes === "number" ? takes : takes(name));
                if (answer === "crash") throw new Error("crashed");
                const turn =
                  pose?.turn ?? (name === "paddle" ? plan.turn(text) : 0);
                return { ...answer, pose: { turn, tilt: 0 } };
              })(),
            ),
        },
      };
    },

    async openPdf(pdf, password, signal) {
      const name = new TextDecoder().decode(pdf);
      const right = /password (\w+)/.exec(name)?.[1];
      if (right && right !== password) throw new NeedsPassword();
      log.push(`open ${name}`);
      running.add(name);
      const close = () => void running.delete(name);
      signal.addEventListener("abort", close);
      return {
        close,
        async text(page) {
          log.push(`text ${name} ${page}`);
          const found = plan.text(name, page);
          if (found === "hang") return never();
          if (found === "crash") throw new Error("crashed");
          return {
            words: [],
            shape: 0.7,
            real: false,
            slanted: false,
            ...found,
          };
        },
        draw: async (page) => new Blob([`${name} ${page}`]),
      };
    },

    toSend: async (_, height) => new Uint8Array(plan.sendSize(height)),

    async cutOut(_, pose, parts, width) {
      const strips = parts.map(
        ({ top, bottom }) => `${top.toFixed(0)}-${bottom.toFixed(0)}`,
      );
      log.push(
        `cut ${strips.join(" ")}${pose?.turn ? ` turned ${pose.turn}` : ""}`,
      );
      return new Uint8Array(plan.sendSize(width));
    },

    keepScreenOn() {
      awake++;
      return () => void awake--;
    },

    isOnline: () => plan.online,

    async send(route, body, token, signal, about) {
      const request = { route, token, body, about } as Request;
      sent.push(request);
      const what = [
        route,
        ...(about ? [`${about.file}.${about.at}`] : []),
        ...(about?.half ? [`half ${about.half}`] : []),
      ].join(" ");
      log.push(`send ${what}`);
      running.add("request");
      const end = () => void running.delete("request");
      const stopped = new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => {
          end();
          reject(signal.reason);
        }),
      );
      stopped.catch(() => {});
      const reply = plan.online ? plan.replies(request, count(what)) : "lost";
      if (reply === "hang") return stopped;
      await Promise.race([wait(1), stopped]);
      end();
      if (reply === "lost") throw new TypeError("no connection");
      const error = typeof reply === "string" ? { code: reply } : reply;
      return "code" in error
        ? Response.json({ error }, { status: 503 })
        : Response.json(reply);
    },
  };

  return {
    phone,
    plan,
    log,
    sent,
    running: () => [...running],
    /** How many times it was asked that the screen stays on, without having ended. */
    awake: () => awake,
  };
}

export type MadeUpPhone = ReturnType<typeof madeUpPhone>;
