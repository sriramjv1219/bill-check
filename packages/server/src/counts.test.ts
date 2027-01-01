import { countsAreOn } from "@bill-check/core/record-counts";
import { describe, expect, test } from "vitest";
import { memoryCounts } from "./counts";
import { handleEvents, handleRead, handleSession, type Server } from "./handle";

// F7 S84: the anonymous counts. They are switched off by a setting, and on only in these tests.

const now = Date.parse("2026-03-10T10:00:00Z");
const server = (more: Partial<Server> = {}): Server => ({
  ai: null,
  secret: "made-up-secret",
  now: () => now,
  ...more,
});

const post = (body: unknown, token?: string) =>
  new Request("https://made-up.test/api/v1/events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Sec-Fetch-Site": "same-origin",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });

const tokenFrom = async (at: Server) =>
  ((await (await handleSession(post({}), at)).json()) as { token: string })
    .token;

const read = { stage: "read", counts: { bill_read: 1, pages_read: 3 } };

describe("S84 count without names", () => {
  test("S84.1 the setting is off, and then the route takes nothing", async () => {
    expect(countsAreOn).toBe(false);
    const reply = await handleEvents(post(read, "any"), server());
    expect(reply.status).toBe(503);
  });

  test("S84.2 a stage is added up once for a session, and by day", async () => {
    const counts = memoryCounts();
    const at = server({ counts });
    const first = await tokenFrom(at);
    for (const token of [first, first, await tokenFrom(at)])
      expect((await handleEvents(post(read, token), at)).status).toBe(200);
    expect(counts.totals).toEqual({
      "2026-03-10 bill_read": 2,
      "2026-03-10 pages_read": 6,
    });
  });

  test("S84.3 only names of the list, each with a number from 0 to 2,500", async () => {
    const counts = memoryCounts();
    const at = server({ counts });
    const token = await tokenFrom(at);
    for (const body of [
      {},
      { stage: "printed", counts: {} },
      { stage: "read", counts: null },
      { stage: "read", counts: [1] },
      { stage: "read", counts: { hospital_lantern: 1 } },
      { stage: "read", counts: { bill_read: -1 } },
      { stage: "read", counts: { bill_read: 2501 } },
      { stage: "read", counts: { bill_read: 1.5 } },
      { stage: "read", counts: { bill_read: "1" } },
    ])
      expect(
        (await handleEvents(post(body, token), at)).status,
        JSON.stringify(body),
      ).toBe(400);
    expect((await handleEvents(post(read), at)).status).toBe(401);
    expect(counts.totals).toEqual({});
  });

  test("S84.2 each call of the AI is counted by why it was asked", async () => {
    const counts = memoryCounts();
    const ai = { tag: "made-up", read: async () => ({}) as never };
    const at = server({ ai, counts });
    const body = {
      look: "first",
      kind: "image",
      jpeg: "/9j/2Q==",
      why: "too_doubtful",
      firstForPage: true,
    };
    await handleRead(post(body, await tokenFrom(at)), at);
    await handleRead(
      post({ ...body, why: "newer_reason" }, await tokenFrom(at)),
      at,
    );
    expect(counts.totals).toEqual({
      "2026-03-10 call_why_too_doubtful": 1,
      "2026-03-10 call_why_unknown": 1,
    });
  });

  test("S84.4 a store that never answers holds up no reading", async () => {
    const never = () => new Promise<void>(() => {});
    const ai = { tag: "made-up", read: async () => ({}) as never };
    const at = server({ ai, counts: { add: never, call: never } });
    const body = {
      look: "first",
      kind: "image",
      jpeg: "/9j/2Q==",
      why: "too_doubtful",
      firstForPage: true,
    };
    const reply = await handleRead(post(body, await tokenFrom(at)), at);
    expect(reply.status).toBe(200);
  });

  test("S84.4 a store that fails fails no request", async () => {
    const broken = async () => {
      throw new Error("down");
    };
    const at = server({ counts: { add: broken, call: broken } });
    const reply = await handleEvents(post(read, await tokenFrom(at)), at);
    expect(reply.status).toBe(200);
  });
});
