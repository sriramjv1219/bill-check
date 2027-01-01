import type {
  AllowanceReply,
  DeleteReply,
  JobReply,
  ReadPage,
  ReadReply,
  SaveReply,
  SessionReply,
} from "@bill-check/core";
import { timingSafeEqual } from "node:crypto";
import { refuse, Refusal, reply } from "./errors";
import {
  bodyOf,
  checkSource,
  toAllowance,
  toReadRequest,
  type Asked,
} from "./requests";
import type { Limits } from "./limits";
import { toCodeHash, toSavedRecord, type RecordStore } from "./records";
import { isToken, newToken } from "./token";

// The routes for AI help and for saved records. Everything about a request stays in its own function, so two pages never mix, and
// nothing of a page is kept or logged.

/** Reads one page. F8 puts the real AI here. It throws a Refusal if it cannot. */
export type PageReader = {
  read: (asked: Asked, request: Request) => Promise<ReadPage>;
  /** Says which AI and prompt it was. */
  tag: string;
};

export type Server = {
  /** Null while there is no AI. Then every route says so. */
  ai: PageReader | null;
  secret: string;
  now: () => number;
  /** Lets a test give an answer before anything else is done. */
  before?: (request: Request) => Promise<void>;
  /** Who takes a second look. One AI does everything, until the trial of F8 has shown whether two are better. */
  secondReader?: (request: Request) => AllowanceReply["secondReader"];
  /** F7: absent or null where there is nowhere to keep records. Then every route of records says so. */
  records?: RecordStore | null;
  limits?: Limits;
  /** F7: what the scheduler sends to start the daily job. Without it the job cannot be started. */
  cronSecret?: string;
};

/** Without AI there is no use in asking again soon. */
const anHour = 3600;

/** "needs" says what a route cannot do without. It gives that, or null if this server does not have it. */
const route =
  <T>(
    needs: (server: Server) => T | null,
    answer: (request: Request, server: Server, what: T) => Promise<unknown>,
    checks: (request: Request) => void = checkSource,
  ) =>
  async (request: Request, server: Server): Promise<Response> => {
    try {
      checks(request);
      const what = needs(server);
      if (what === null) throw new Refusal("BUSY", anHour);
      await server.before?.(request);
      return reply(await answer(request, server, what));
    } catch (error) {
      // Any other error is our own mistake. Its text could hold words of the bill, so it goes nowhere.
      return refuse(error instanceof Refusal ? error : new Refusal("BUSY"));
    }
  };

const needsAi = ({ ai }: Server) => ai;
const needsRecords = ({ records, limits }: Server) =>
  records && limits ? { records, limits } : null;

function bearer(request: Request) {
  const [, value = ""] =
    /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "") ?? [];
  return value;
}

function checkToken(request: Request, { secret, now }: Server) {
  if (!isToken(bearer(request), secret, now())) throw new Refusal("BAD_TOKEN");
}

export const handleSession = route(
  ({ ai, records }) => ai ?? records ?? null,
  async (_, { secret, now }): Promise<SessionReply> => newToken(secret, now()),
);

/** F8 counts here. Until then every page of a bill is granted. */
export const handleAllowance = route(
  needsAi,
  async (request, server): Promise<AllowanceReply> => {
    checkToken(request, server);
    const pages = toAllowance(await bodyOf(request, 1024 * 1024));
    const secondReader = server.secondReader?.(request) ?? "same";
    return { pages, extraLooks: 2 * pages, secondReader };
  },
);

export const handleRead = route(
  needsAi,
  async (request, server, ai): Promise<ReadReply> => {
    checkToken(request, server);
    const asked = toReadRequest(await bodyOf(request));
    const page = await ai.read(asked, request);
    // With two AIs, the second one takes every "check".
    const isSecond =
      asked.look === "check" && server.secondReader?.(request) === "other";
    const slot = isSecond ? "second" : "first";
    return { page, ai: { slot, tag: ai.tag } };
  },
);

/** The most that a record can be as it is sent. */
const mostRecord = 1024 * 1024;

/** The date in India, which is ahead of UTC by five and a half hours all year. */
const dayInIndia = (now: number) =>
  new Date(now + 330 * 60_000).toISOString().slice(0, 10);

/**
 * The session only shows that the request comes from our page. Nothing of it goes to the store or anywhere else, so
 * no record can be linked to a session.
 */
export const handleSave = route(
  needsRecords,
  async (request, server, { records, limits }): Promise<SaveReply> => {
    checkToken(request, server);
    // Checked first, so that what is not a record uses up no try.
    const record = toSavedRecord(await bodyOf(request, mostRecord));
    if (!limits.save(server.now())) throw new Refusal("BUSY", 60);
    const saved = await records
      .save(record, dayInIndia(server.now()))
      .catch(() => {
        // What the database said can hold the record, so it goes nowhere.
        throw new Refusal("SAVE_FAILED");
      });
    return { status: saved ? "saved" : "already_saved" };
  },
);

export const handleDelete = route(
  needsRecords,
  async (request, server, { records, limits }): Promise<DeleteReply> => {
    checkToken(request, server);
    const codeHash = toCodeHash((await bodyOf(request, 1024)).codeHash);
    if (!limits.remove(server.now())) throw new Refusal("BUSY", 60);
    return { deleted: await records.remove(codeHash) };
  },
);

/** Started by the scheduler, which is not our page and has no session. */
export const handleDaily = route(
  ({ records, cronSecret }) =>
    records && cronSecret ? { records, cronSecret } : null,
  async (request, { now }, { records, cronSecret }): Promise<JobReply> => {
    const given = Buffer.from(bearer(request));
    const wanted = Buffer.from(cronSecret);
    if (given.length !== wanted.length || !timingSafeEqual(given, wanted))
      throw new Refusal("BAD_TOKEN");
    return records.daily(dayInIndia(now()));
  },
  () => {},
);
