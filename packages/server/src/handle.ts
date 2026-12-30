import type {
  AllowanceReply,
  ReadPage,
  ReadReply,
  SessionReply,
} from "@bill-check/core";
import { refuse, Refusal, reply } from "./errors";
import {
  bodyOf,
  checkSource,
  toAllowance,
  toReadRequest,
  type Asked,
} from "./requests";
import { isToken, newToken } from "./token";

// The three routes for AI help. Everything about a request stays in its own function, so two pages never mix, and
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
};

/** Without AI there is no use in asking again soon. */
const anHour = 3600;

const handler =
  (
    answer: (
      request: Request,
      server: Server & { ai: PageReader },
    ) => Promise<unknown>,
  ) =>
  async (request: Request, server: Server): Promise<Response> => {
    try {
      checkSource(request);
      const { ai } = server;
      if (!ai) throw new Refusal("BUSY", anHour);
      await server.before?.(request);
      return reply(await answer(request, { ...server, ai }));
    } catch (error) {
      // Any other error is our own mistake. Its text could hold words of the bill, so it goes nowhere.
      return refuse(error instanceof Refusal ? error : new Refusal("BUSY"));
    }
  };

function checkToken(request: Request, { secret, now }: Server) {
  const [, token = ""] =
    /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "") ?? [];
  if (!isToken(token, secret, now())) throw new Refusal("BAD_TOKEN");
}

export const handleSession = handler(
  async (_, { secret, now }): Promise<SessionReply> => newToken(secret, now()),
);

/** F8 counts here. Until then every page of a bill is granted. */
export const handleAllowance = handler(
  async (request, server): Promise<AllowanceReply> => {
    checkToken(request, server);
    const pages = toAllowance(await bodyOf(request, 1024 * 1024));
    const secondReader = server.secondReader?.(request) ?? "same";
    return { pages, extraLooks: 2 * pages, secondReader };
  },
);

export const handleRead = handler(
  async (request, server): Promise<ReadReply> => {
    checkToken(request, server);
    const asked = toReadRequest(await bodyOf(request));
    const page = await server.ai.read(asked, request);
    // With two AIs, the second one takes every "check".
    const isSecond =
      asked.look === "check" && server.secondReader?.(request) === "other";
    const slot = isSecond ? "second" : "first";
    return { page, ai: { slot, tag: server.ai.tag } };
  },
);
