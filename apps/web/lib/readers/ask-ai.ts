import {
  settings,
  toReadPage,
  type AllowanceReply,
  type ErrorCode,
  type ErrorReply,
  type ReadPage,
  type ReadReply,
  type ReadRequest,
  type SessionReply,
} from "@bill-check/core";
import { TooLate, within } from "./awake";
import type { Phone, SentPage } from "./phone";
import { anyOf } from "./signals";

// Asks our own server for AI help, one page at a time. It knows how to wait and how to try again. What to ask, and what
// to do without an answer, is decided elsewhere.

/** The server answered, and it was no. */
export class Refused extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(code);
  }
}

/** The request may have arrived, but its answer did not: it was late, or the connection broke. */
export class NoAnswer extends Error {
  constructor(readonly late: boolean) {
    super();
  }
}

/** The phone has no connection. */
export class NoSignal extends Error {}

/** How long to wait before trying again, in seconds. */
const pauses = [2, 6];

export function createAi(phone: Phone, signal: AbortSignal) {
  async function once(
    route: string,
    body: unknown,
    token: string | null,
    limit: number,
    about?: SentPage,
  ): Promise<unknown> {
    const own = new AbortController();
    const both = anyOf(signal, own.signal);
    try {
      const { ok, reply } = await within(
        phone,
        limit * 1000,
        (async () => {
          const response = await phone.send(route, body, token, both, about);
          const reply: unknown = await response.json().catch(() => {
            throw new Refused("BUSY"); // not from our own code, but from the host
          });
          return { ok: response.ok, reply };
        })(),
      );
      if (ok) return reply;
      const { error } = reply as Partial<ErrorReply>;
      throw new Refused(error?.code ?? "BUSY", error?.retryAfterSeconds);
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof Refused) throw error;
      const late = error instanceof TooLate;
      if (late) own.abort();
      if (!phone.isOnline()) throw new NoSignal();
      throw new NoAnswer(late);
    }
  }

  /** Tries again after 2 and 6 seconds, if that can help. */
  async function patiently<T>(
    ask: () => Promise<T>,
    helps: (error: unknown) => boolean,
  ): Promise<T> {
    for (const pause of pauses)
      try {
        return await ask();
      } catch (error) {
        if (!helps(error)) throw error;
        await phone.wait(pause * 1000);
        signal.throwIfAborted();
      }
    return ask();
  }

  /** Not if the server says that it takes longer. */
  const isBusy = (error: unknown) =>
    error instanceof Refused &&
    error.code === "BUSY" &&
    (error.retryAfterSeconds ?? 0) <= 10;
  const isBusyOrLost = (error: unknown) =>
    isBusy(error) || error instanceof NoAnswer;

  const short = settings.allowanceReplySeconds;

  return {
    session: async () =>
      (
        (await patiently(
          () => once("sessions", {}, null, short),
          isBusyOrLost,
        )) as SessionReply
      ).token,

    /** Sets how many pages of this bill need AI. It is a total, so asking twice changes nothing. */
    allowance: async (token: string, totalPages: number) =>
      (await patiently(
        () => once("allowance", { totalPages }, token, short),
        isBusyOrLost,
      )) as AllowanceReply,

    /** Has one page read. An answer that does not fit counts as a bad reading. */
    async read(
      token: string,
      request: ReadRequest,
      about: SentPage,
      /** F7: which AI answered, for the reader versions of a saved record. */
      heard: (ai: ReadReply["ai"]) => Promise<void> = async () => {},
    ): Promise<ReadPage> {
      const reply = await patiently(
        () => once("read", request, token, settings.readReplySeconds, about),
        isBusy,
      );
      const page = toReadPage((reply as { page?: unknown } | null)?.page);
      if (!page) throw new Refused("BAD_READING");
      const { ai } = reply as Partial<ReadReply>;
      if (ai) await heard(ai);
      return page;
    },
  };
}
