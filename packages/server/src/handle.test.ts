import { readFileSync } from "node:fs";
import type { ReadPage } from "@bill-check/core";
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  handleAllowance,
  handleRead,
  handleSession,
  type PageReader,
  type Server,
} from "./handle";
import {
  label,
  standIn,
  toPage,
  withMisreads,
  type Label,
  type Misread,
} from "./stand-in";

const key = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../test-bills/answers/${name}.json`, import.meta.url),
      "utf8",
    ),
  );
const madeUp = standIn(async () => [key("bill-001"), key("bill-004")]);

const page = {
  look: "first",
  kind: "image",
  why: "reader_failed",
  firstForPage: true,
  jpeg: "/9j/AAAA",
};
const text = {
  look: "first",
  kind: "text",
  why: "no_columns",
  firstForPage: true,
  pieces: [{ n: 0, text: "Gauze Swab", x: 10, y: 20 }],
};

const ask = (
  body: unknown,
  headers: Record<string, string> = {},
  about: Label = {},
) =>
  new Request("http://localhost/api/v1/read", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Sec-Fetch-Site": "same-origin",
      [label]: JSON.stringify(about),
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const token = async (server: Server = madeUp) =>
  (await jsonOf(await handleSession(ask({}), server))).token as string;
const signed = async (body: unknown, about?: Label, server = madeUp) =>
  handleRead(
    ask(body, { Authorization: `Bearer ${await token(server)}` }, about),
    server,
  );
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const jsonOf = async (response: Response) => (await response.json()) as any;
const codeOf = async (response: Response) => [
  response.status,
  (await jsonOf(response)).error?.code,
];

const logs = (["log", "info", "warn", "error"] as const).map((name) =>
  vi.spyOn(console, name),
);
// Nothing of a request is ever written anywhere.
afterEach(() => {
  for (const log of logs) expect(log).not.toHaveBeenCalled();
});

describe("S25.7 the session, allowance and read routes", () => {
  test("a session lasts 4 hours, and its token is signed", async () => {
    let now = 1000;
    const server = { ...madeUp, now: () => now };
    const reply = await handleSession(ask({}), server);
    expect(reply.headers.get("cache-control")).toBe("no-store");
    const { token, expiresAt } = await jsonOf(reply);
    expect(new Date(expiresAt).getTime()).toBe(1000 + 4 * 3_600_000);
    const send = (token: string) =>
      handleAllowance(
        ask({ totalPages: 2 }, { Authorization: `Bearer ${token}` }),
        server,
      );
    expect(await jsonOf(await send(token))).toEqual({
      pages: 2,
      extraLooks: 4,
      secondReader: "same",
    });
    now += 4 * 3_600_000;
    expect(await codeOf(await send(token))).toEqual([401, "BAD_TOKEN"]);
    now = 1000;
    for (const wrong of [
      token.replace(/^./, "0").replace(/\.\d/, ".9"),
      `${token}x`,
      `${token}.x`,
      "",
    ])
      expect(await codeOf(await send(wrong))).toEqual([401, "BAD_TOKEN"]);
  });

  test("the made-up AI gives the page that is asked for", async () => {
    const about = { file: "bill-004-page-02.jpg", page: 1 };
    const reply = await jsonOf(await signed(page, about));
    expect(reply.ai).toEqual({ slot: "first", tag: "made-up" });
    const lines = key("bill-004").lines.filter(
      (line: { page: number }) => line.page === 2,
    );
    expect(reply.page.rows).toHaveLength(lines.length);
    expect(reply.page.rows[0]).toMatchObject({
      text: lines[0].item,
      amount: (lines[0].amount / 100).toFixed(2),
    });
    const pdf = await signed(text, { file: "bill-001.pdf", page: 7 });
    expect((await jsonOf(pdf)).page).toMatchObject({
      pdfCheck: "passed",
      totals: { gross: "176398.45" },
    });
    expect(await codeOf(await signed(page, { file: "other.jpg" }))).toEqual([
      422,
      "UNREADABLE",
    ]);
  });
});

describe("S25.8 what is refused", () => {
  test.each([
    ["another website", { "Sec-Fetch-Site": "cross-site" }],
    ["another part of a site", { "Sec-Fetch-Site": "same-site" }],
  ])("a request from %s", async (_, headers) => {
    const reply = await handleSession(ask({}, headers), madeUp);
    expect(await codeOf(reply)).toEqual([400, "BAD_REQUEST"]);
  });

  test("a browser that does not say where it comes from needs our own origin", async () => {
    const send = (headers: Record<string, string>) => {
      const request = ask({}, headers);
      request.headers.delete("sec-fetch-site");
      return handleSession(request, madeUp);
    };
    const host = "bill-check.example";
    expect((await send({ Host: host, Origin: `https://${host}` })).status).toBe(
      200,
    );
    for (const headers of [
      {},
      { Host: host },
      { Host: host, Origin: "null" },
      { Host: host, Origin: "https://example.com" },
    ] as Record<string, string>[])
      expect((await send(headers)).status).toBe(400);
  });

  test("a missing token", async () => {
    for (const handle of [handleRead, handleAllowance])
      expect(await codeOf(await handle(ask(page), madeUp))).toEqual([
        401,
        "BAD_TOKEN",
      ]);
  });

  test.each<[string, unknown]>([
    ["not JSON", "{"],
    ["a list", []],
    ["a wrong pair of look and why", { ...page, why: "rows_disagree" }],
    ["AI on PDF text for a slow phone", { ...text, why: "too_slow" }],
    ["PDF text a second time", { ...text, look: "retake" }],
    ["an unknown look", { ...page, look: "glance" }],
    ["no firstForPage", { ...page, firstForPage: undefined }],
    ["no reason", { ...page, why: undefined }],
    ["no picture", { ...page, jpeg: undefined }],
    ["a picture that is no JPEG", { ...page, jpeg: "iVBORw0KGgo=" }],
    ["pieces without a place", { ...text, pieces: [{ n: 0, text: "a" }] }],
    ["no pieces", { ...text, pieces: [] }],
    [
      "a close-up without its rows",
      { ...page, look: "check", why: "rows_disagree" },
    ],
  ])("%s", async (_, body) => {
    expect(await codeOf(await signed(body))).toEqual([400, "BAD_REQUEST"]);
  });

  test("a form instead of JSON", async () => {
    const reply = await handleRead(
      ask("a=1", {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Bearer ${await token()}`,
      }),
      madeUp,
    );
    expect(reply.status).toBe(400);
  });

  test("too much data", async () => {
    const long = (bytes: number) => ({
      ...page,
      jpeg: `/9j/${"A".repeat(Math.ceil(bytes / 3) * 4)}`,
    });
    for (const body of [long(2.6 * 1024 * 1024), long(4 * 1024 * 1024)])
      expect(await codeOf(await signed(body))).toEqual([413, "PAGE_TOO_LARGE"]);
    const right = await signed(long(2.4 * 1024 * 1024), {
      file: "bill-004-page-02.jpg",
    });
    expect(right.status).toBe(200);
  });

  test("an allowance of no page, or of more than 60", async () => {
    const authorization = { Authorization: `Bearer ${await token()}` };
    for (const totalPages of [0, 61, 1.5, "2", undefined])
      expect(
        (await handleAllowance(ask({ totalPages }, authorization), madeUp))
          .status,
      ).toBe(400);
  });

  test("an unknown field is dropped, and an unknown reason does not stop the page", async () => {
    const read = vi.fn(async () => ({}));
    const server = {
      ...madeUp,
      ai: { read, tag: "a" } as unknown as PageReader,
    };
    const body = { ...page, why: "a_newer_reason", patient: "Made Up" };
    expect((await signed(body, {}, server)).status).toBe(200);
    expect(read).toHaveBeenCalledWith(
      {
        look: "first",
        kind: "image",
        firstForPage: true,
        jpeg: page.jpeg,
        why: null,
      },
      expect.anything(),
    );
    const check = {
      ...page,
      look: "check",
      why: "total_doubtful",
      want: "totals",
      items: ["Gross Total"],
    };
    expect((await signed(check, {}, server)).status).toBe(200);
  });
});

test("S25.9 two pages that arrive together never mix, and nothing of them is kept", async () => {
  let release = () => {};
  const both = new Promise<void>((done) => (release = done));
  let waiting = 0;
  const server: Server = {
    ...madeUp,
    ai: {
      tag: "made-up",
      async read(asked, request) {
        if (++waiting === 2) release();
        await both; // both are in the server now
        return madeUp.ai!.read(asked, request);
      },
    },
  };
  const names = ["bill-004-page-01.jpg", "bill-004-page-02.jpg"];
  const replies = await Promise.all(
    names.map(async (file) => jsonOf(await signed(page, { file }, server))),
  );
  expect(replies.map(({ page }) => page.printedPage)).toEqual([1, 2]);
  expect(replies[0].page.rows).not.toEqual(replies[1].page.rows);
});

test("S25.10 without AI, every route says that it is not available", async () => {
  const server: Server = { ai: null, secret: "", now: () => 0 };
  for (const handle of [handleSession, handleAllowance, handleRead]) {
    const reply = await handle(ask(page), server);
    expect(reply.status).toBe(503);
    expect(await jsonOf(reply)).toEqual({
      error: { code: "BUSY", retryAfterSeconds: 3600 },
    });
  }
});

test("an error of our own is not told, and holds nothing of the bill", async () => {
  const server: Server = {
    ...madeUp,
    ai: {
      tag: "a",
      read: async () => {
        throw new Error("could not read Gauze Swab");
      },
    },
  };
  const reply = await signed(page, {}, server);
  expect(reply.status).toBe(503);
  expect(await reply.text()).not.toContain("Gauze");
});

test("the made-up AI says what a test asks for", async () => {
  const reply = await signed(page, { say: "DAILY_LIMIT" });
  expect(reply.status).toBe(429);
  expect(await jsonOf(reply)).toEqual({
    error: { code: "DAILY_LIMIT", retryAfterSeconds: 21_600 },
  });
});

describe("S49 S50 the made-up AI, asked to look again", () => {
  const look = (want: string, more = {}) => ({
    look: "check",
    kind: "image",
    why: {
      rows: "rows_disagree",
      totals: "total_doubtful",
      dates: "dates_doubtful",
    }[want],
    firstForPage: false,
    jpeg: "/9j/AAAA",
    want,
    items: [],
    ...more,
  });
  const file = "bill-004-page-04.jpg";
  const pageOf = async (body: unknown, about: Label) =>
    (await jsonOf(await signed(body, about))).page as ReadPage;

  test("a cut-out of rows holds only the rows that it shows, and nothing else", async () => {
    const { lines } = key("bill-004") as {
      lines: { no: number; page: number; top: number; bottom: number }[];
    };
    const row = lines.find(({ no }) => no === 129)!;
    const parts = [{ top: row.top - 5, bottom: row.bottom + 0.5 }];
    const page = await pageOf(look("rows"), { file, parts });
    expect(page.rows.at(-1)?.serial).toBe(129);
    expect(page.rows.length).toBeLessThan(6);
    expect(page).toMatchObject({ header: null, totals: {}, subtotals: [] });
    expect(page.rows[0]).toMatchObject({ section: null, top: null });
  });

  test("totals and dates have no rows", async () => {
    const totals = await pageOf(look("totals"), {
      file: "bill-004-page-06.jpg",
    });
    expect(totals.rows).toEqual([]);
    expect(totals.totals.gross).toBe("91884.10");
    const dates = await pageOf(look("dates"), { file: "bill-004-page-01.jpg" });
    expect(dates).toMatchObject({
      rows: [],
      totals: {},
      header: { admitted: "2026-10-07" },
    });
  });

  test("it repeats a planted mistake in every look, or makes it in one only", async () => {
    const wrong = { page: 4, line: 129, field: "amount", value: "53.50" };
    const amounts = async (misreads: Label["misreads"]) =>
      Promise.all(
        [{ ...page }, look("rows"), look("rows", { look: "again" })].map(
          async (body) =>
            (await pageOf(body, { file, misreads })).rows.find(
              ({ serial }) => serial === 129,
            )?.amount,
        ),
      );
    expect(await amounts([wrong])).toEqual(["53.50", "53.50", "53.50"]);
    expect(await amounts([{ ...wrong, looks: ["check"] }])).toEqual([
      "58.50",
      "53.50",
      "58.50",
    ]);
    expect(await amounts([{ ...wrong, value: "gone" }])).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  test("a second AI takes the second looks, if a test asks for one", async () => {
    const about: Label = { file, secondReader: "other" };
    const slot = async (body: unknown) =>
      (await jsonOf(await signed(body, about))).ai.slot;
    expect(await slot(page)).toBe("first");
    expect(await slot(look("rows"))).toBe("second");
    expect(await slot(look("rows", { look: "again" }))).toBe("first");
  });
});

describe("S49 S50 what the made-up AI can get wrong", () => {
  const found = toPage(key("bill-004"), 5);
  const last = toPage(key("bill-004"), 6);
  const wrong = (field: string, value: string | null, line?: number) => ({
    page: 5,
    field,
    value,
    ...(line && { line }),
  });
  const { serial } = found.rows[1]!;

  test("it misses a subtotal or a receipt", () => {
    const { section } = found.subtotals[0]!;
    expect(
      withMisreads(found, [wrong(section, null)], "first").subtotals,
    ).toEqual(found.subtotals.slice(1));
    const { ref } = last.receipts[0]!;
    expect(withMisreads(last, [wrong(ref, null)], "first").receipts).toEqual(
      last.receipts.slice(1),
    );
  });

  test.each([
    { page: 4, line: 999, field: "amount", value: "1.00" },
    { page: 4, line: 129, field: "amout", value: "1.00" },
    { page: 99, line: 129, field: "amount", value: "1.00" },
    { page: 4, field: "admitted", value: "2026-10-01" },
    { page: 4, line: 129, field: "rate", value: "1.00" },
    { page: 6, field: "gross", value: "gone" },
    { page: 6, field: "grosss", value: "1.00" },
    { page: 4, line: 129, field: "amount", value: "58.50" },
    { page: 4, line: 129, field: "tax", value: null },
    { page: 4, line: 129, field: "amount", value: "1.00", looks: [] },
    // As the cases of planted.json have it.
    { line: 129, field: "amount", value: "1.00" } as Misread,
  ])("a mistake that would change nothing is an error: %o", async (one) => {
    const own = standIn(async () => [
      { ...key("bill-004"), notPrinted: ["rate"] },
    ]);
    const file = "bill-004-page-04.jpg";
    // Not "BUSY": the app goes on without AI then, and the test could pass.
    expect(
      await codeOf(await signed(page, { file, misreads: [one] }, own)),
    ).toEqual([400, "BAD_REQUEST"]);
  });

  test("a mistake for one bill says nothing of another, and one for an unknown file is an error", async () => {
    const wrong = {
      page: 4,
      line: 129,
      field: "amount",
      value: "1.00",
      file: "bill-004-page-04.jpg",
    };
    const read = async (file: string, misread: Misread = wrong) =>
      codeOf(await signed(page, { file, misreads: [misread] }));
    expect(await read("bill-001.pdf")).toEqual([200, undefined]);
    expect(await read("other.jpg")).toEqual([422, "UNREADABLE"]);
    expect(await read("other.jpg", { ...wrong, file: "other.jpg" })).toEqual([
      400,
      "BAD_REQUEST",
    ]);
  });

  test("a cut-out of a page whose rows have no place is an error", async () => {
    const { lines, ...bill } = key("bill-004");
    const own = standIn(async () => [
      {
        ...bill,
        lines: lines.map((line: object) => ({ ...line, top: undefined })),
      },
    ]);
    const body = {
      ...page,
      look: "check",
      why: "rows_disagree",
      firstForPage: false,
      want: "rows",
      items: [],
    };
    const file = "bill-004-page-04.jpg";
    const parts = [{ top: 10, bottom: 12 }];
    expect(await codeOf(await signed(body, { file, parts }, own))).toEqual([
      400,
      "BAD_REQUEST",
    ]);
    expect((await signed(body, { file }, own)).status).toBe(200);
  });

  test("it gives a row twice, and differently", () => {
    const { rows } = withMisreads(
      found,
      [wrong("", "twice", serial!), wrong("amount", "1.00", serial!)],
      "first",
    );
    expect(rows.slice(1, 3).map(({ amount }) => amount)).toEqual([
      "1.00",
      found.rows[1]!.amount,
    ]);
  });

  test("it does not see what the paper does not show", async () => {
    const own = standIn(async () => [
      { ...key("bill-004"), notPrinted: ["serial", "rate"] },
    ]);
    const reply = await signed(page, { file: "bill-004-page-04.jpg" }, own);
    const { rows } = ((await jsonOf(reply)) as { page: ReadPage }).page;
    expect(rows[0]).toMatchObject({ serial: null, rate: null });
    expect(rows[0]!.amount).not.toBeNull();
  });

  test("it can point at the wrong columns of a PDF", async () => {
    const reply = await signed(text, {
      file: "bill-001.pdf",
      pointsWrong: true,
    });
    expect((await jsonOf(reply)).page.pdfCheck).toBe("failed");
  });
});
