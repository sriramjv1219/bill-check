import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  firstPage,
  newBill,
  newPage,
  readPdfPage,
  type PageRecord,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { pageOf } from "@bill-check/core/made-up-page";
import { toRecord, type SavedRecord } from "@bill-check/core/record";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import {
  handleDaily,
  handleDelete,
  handleSave,
  handleSession,
  type Server,
} from "./handle";
import { createLimits } from "./limits";
import { localDatabase } from "./local-database";
import type { RecordStore } from "./records";

// Made-up records against a database inside Node that has our migration. Nothing here reaches Supabase.

let database: Awaited<ReturnType<typeof localDatabase>>;
beforeAll(async () => {
  database = await localDatabase(
    fileURLToPath(new URL("../../../supabase/migrations", import.meta.url)),
  );
}, 30_000);
beforeEach(async () => {
  await database.db.exec("delete from bills; delete from monthly_rates");
});

const logs = (["log", "info", "warn", "error"] as const).map((name) =>
  vi.spyOn(console, name),
);
// S80.5: nothing of a request, a record or a code is ever written anywhere.
afterEach(() => {
  for (const log of logs) expect(log).not.toHaveBeenCalled();
});

const hash = (code: string) => createHash("sha256").update(code).digest("hex");

/** A record as the phone builds it from a made-up bill. */
function built(code = "made-up"): SavedRecord {
  const charge = (no: string, name: string, amount: string) => ({
    no,
    date: "03-03-2026",
    name,
    qty: "1",
    rate: amount,
    amount,
  });
  const page: PageRecord = {
    ...newPage(1, 1, "pdf"),
    results: { P1: { ok: true, why: null } },
    pdf: readPdfPage(
      pageOf([
        "LANTERN HILL HOSPITAL",
        "Admission Date: 02-03-2026",
        "Discharge Date: 07-03-2026",
        {
          no: "No",
          date: "Date",
          name: "Particulars",
          qty: "Qty",
          rate: "Rate",
          amount: "Amount",
        },
        charge("1", "Complete Blood Count", "400.00"),
        charge("2", "Complete Blood Count", "400.00"),
        { name: "Gross Total", amount: "800.00" },
      ]),
      firstPage,
    ),
  };
  return toRecord({
    bill: newBill("r"),
    pages: [page],
    items,
    feedback: { usefulness: 5, plan: "desk" },
    codeHash: hash(code),
    pdfFiles: [1],
  })!;
}

const noon = (day: string) => Date.parse(`${day}T12:00:00+05:30`);

function server(
  day = "2026-03-10",
  records: RecordStore | null = database.store,
): Server {
  return {
    ai: null,
    secret: "made-up-secret",
    cronSecret: "made-up-cron-secret",
    now: () => noon(day),
    records,
    limits: createLimits(),
  };
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/v1/records", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Sec-Fetch-Site": "same-origin",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const jsonOf = async (response: Response) => (await response.json()) as any;
const codeOf = async (response: Response) => [
  response.status,
  (await jsonOf(response)).error?.code,
];
const signed = async (body: unknown, at: Server) => {
  const session = await jsonOf(await handleSession(post({}), at));
  return post(body, { Authorization: `Bearer ${session.token}` });
};
const save = async (body: unknown, at = server()) =>
  handleSave(await signed(body, at), at);
const remove = async (codeHash: unknown, at = server()) =>
  handleDelete(await signed({ codeHash }, at), at);
const daily = (at: Server, secret = "made-up-cron-secret") =>
  handleDaily(
    new Request("http://localhost/api/v1/jobs/daily", {
      headers: { Authorization: `Bearer ${secret}` },
    }),
    at,
  );

const rows = async (query: string) =>
  (await database.db.query<Record<string, unknown>>(query)).rows;
const counts = async () =>
  (
    await rows(
      "select (select count(*) from bills)::int as bills, (select count(*) from bill_lines)::int as lines, (select count(*) from bill_findings)::int as findings",
    )
  )[0];
const empty = { bills: 0, lines: 0, findings: 0 };

describe("S80 save it once, and safely", () => {
  test("S80.1 a built record is stored as it is, with the day in India", async () => {
    const record = built();
    expect(await jsonOf(await save(record))).toEqual({ status: "saved" });
    expect(await counts()).toEqual({ bills: 1, lines: 2, findings: 1 });
    const [bill] = await rows(
      "select *, encode(code_hash, 'hex') as hex, saved_on::text as day, bill_month::text as month from bills",
    );
    expect(bill).toMatchObject({
      hex: record.code_hash,
      day: "2026-03-10",
      month: "2026-03-01",
      hospital: "lantern hill hospital",
      nights: 5,
      next_step: "ask_hospital",
      usefulness: 5,
    });
  });

  test("S80.1 anything of the wrong shape is refused, and nothing of it is stored", async () => {
    const record = built();
    const line = record.lines[0]!;
    const bad: unknown[] = [
      "not json",
      [],
      { ...record, code_hash: "abc" },
      { ...record, consent_version: "2" },
      { ...record, consent_version: undefined },
      { ...record, reader_version: "Ravi Kumar" },
      { ...record, rules_version: "five" },
      { ...record, source: "paper" },
      { ...record, bill_month: "2026-03-14" },
      { ...record, nights: 1.5 },
      { ...record, pages: 0 },
      { ...record, pages: 61 },
      { ...record, pages_unread: 2 },
      { ...record, usefulness: 9 },
      { ...record, nps: 11 },
      { ...record, next_step: "sue" },
      { ...record, lines: "none" },
      { ...record, lines: Array.from({ length: 2501 }, () => line) },
      { ...record, lines: [line, line] },
      { ...record, lines: [{ ...line, amount_paise: null }] },
      { ...record, lines: [{ ...line, category: "Ravi" }] },
      { ...record, lines: [{ ...line, corrected: "yes" }] },
      { ...record, findings: [{ ...record.findings[0], check_id: "X-1" }] },
      { ...record, findings: [{ ...record.findings[0], line_nos: ["a"] }] },
    ];
    const at = server();
    for (const body of bad)
      expect(await codeOf(await save(body, at))).toEqual([400, "BAD_REQUEST"]);
    const long = { ...record, extra: "x".repeat(1024 * 1024) };
    expect(await codeOf(await save(long, at))).toEqual([413, "PAGE_TOO_LARGE"]);
    expect(await counts()).toEqual(empty);
  });

  test("S80.1 S80.2 an unknown field is dropped, and a name that is not ours becomes empty", async () => {
    const record = built();
    const body = {
      ...record,
      patient: "Meenakshi Sundaram",
      hospital: "Meenakshi Sundaram",
      city: "14 Temple Tank Street",
      lines: [
        { ...record.lines[0], item_id: "meenakshi", text: "UHID48213377" },
      ],
      findings: [{ ...record.findings[0], note: "9840012345" }],
    };
    expect(await jsonOf(await save(body))).toEqual({ status: "saved" });
    const stored = JSON.stringify([
      await rows("select * from bills"),
      await rows("select * from bill_lines"),
      await rows("select * from bill_findings"),
    ]);
    expect(stored).not.toMatch(/meenakshi|temple|48213377|9840012345/i);
    expect(await rows("select hospital, city from bills")).toEqual([
      { hospital: null, city: null },
    ]);
  });

  test("S80.3 the same record again, with a new session and on another day, makes one record", async () => {
    const record = built();
    expect(await jsonOf(await save(record))).toEqual({ status: "saved" });
    const later = await save(record, server("2026-03-11"));
    expect(await jsonOf(later)).toEqual({ status: "already_saved" });
    expect(await counts()).toEqual({ bills: 1, lines: 2, findings: 1 });
  });

  test("S80.4 only our own site with a session, and only so often in a minute", async () => {
    const at = server();
    const elsewhere = post(built(), { "Sec-Fetch-Site": "cross-site" });
    expect(await codeOf(await handleSave(elsewhere, at))).toEqual([
      400,
      "BAD_REQUEST",
    ]);
    expect(await codeOf(await handleSave(post(built()), at))).toEqual([
      401,
      "BAD_TOKEN",
    ]);
    expect(await codeOf(await handleDelete(post({}), at))).toEqual([
      401,
      "BAD_TOKEN",
    ]);
    for (let i = 0; i < 60; i++)
      expect((await save(built(), at)).status).toBe(200);
    const refused = await save(built("one more"), at);
    expect(await jsonOf(refused)).toEqual({
      error: { code: "BUSY", retryAfterSeconds: 60 },
    });
    for (let i = 0; i < 30; i++)
      expect((await remove(hash("none"), at)).status).toBe(200);
    expect((await remove(hash("none"), at)).status).toBe(503);
    expect(await counts()).toMatchObject({ bills: 1 });
  });

  test("S80.1 the numbers of lines can run past the count of lines, where rows were left out", async () => {
    const record = built();
    const body = {
      ...record,
      lines: [{ ...record.lines[0]!, line_no: 2510 }],
      findings: [{ ...record.findings[0]!, line_nos: [2510] }],
    };
    expect(await jsonOf(await save(body))).toEqual({ status: "saved" });
  });

  test("S80.4 what is refused for its shape uses up no try of a family", async () => {
    const at = server();
    for (let i = 0; i < 100; i++) {
      expect((await save({}, at)).status).toBe(400);
      expect((await remove("no", at)).status).toBe(400);
    }
    expect(await jsonOf(await save(built(), at))).toEqual({ status: "saved" });
    expect((await remove(hash("made-up"), at)).status).toBe(200);
  });

  test("S80.5 no column could hold a session", async () => {
    const columns = await rows(
      "select column_name from information_schema.columns where table_schema = 'public'",
    );
    expect(columns.length).toBeGreaterThan(30);
    for (const { column_name } of columns)
      expect(column_name).not.toMatch(/session|token|ip|agent|device/);
  });

  test("S80.6 a database that fails says only that it failed", async () => {
    const fails = async (): Promise<never> => {
      throw new Error(`duplicate ${built().code_hash} lantern hill hospital`);
    };
    const at = server("2026-03-10", {
      save: fails,
      remove: fails,
      daily: fails,
    });
    const saved = await save(built(), at);
    expect(saved.status).toBe(502);
    expect(await saved.text()).toBe('{"error":{"code":"SAVE_FAILED"}}');
    for (const answer of [await remove(hash("a"), at), await daily(at)])
      expect(await answer.text()).toBe('{"error":{"code":"BUSY"}}');
  });

  test("S80.1 without a store, every route of records says no", async () => {
    const at = server("2026-03-10", null);
    const without: Server = { ...at, ai: null };
    for (const answer of [
      await handleSave(post(built()), without),
      await handleDelete(post({}), without),
      await daily(without),
      await handleSession(post({}), without),
    ])
      expect(await codeOf(answer)).toEqual([503, "BUSY"]);
  });
});

describe("S81 delete my saved data", () => {
  test("S81.3 the right code deletes the record with its lines and points", async () => {
    await save(built("mine"));
    await save(built("another"));
    expect(await jsonOf(await remove(hash("mine")))).toEqual({ deleted: true });
    expect(await counts()).toEqual({ bills: 1, lines: 2, findings: 1 });
    expect(await jsonOf(await remove(hash("mine")))).toEqual({
      deleted: false,
    });
  });

  test("S81.4 a wrong code deletes nothing and shows nothing", async () => {
    await save(built("mine"));
    const answer = await remove(hash("guess"));
    expect(await answer.text()).toBe('{"deleted":false}');
    for (const bad of ["", "mine", null, 7])
      expect(await codeOf(await remove(bad))).toEqual([400, "BAD_REQUEST"]);
    expect(await counts()).toEqual({ bills: 1, lines: 2, findings: 1 });
  });
});

describe("save, look, delete and look again", () => {
  test("S79.2 S80.1 S81.3 what the database holds for a bill full of a family's details, before and after", async () => {
    const code = "made-up-code-of-this-family";
    // Made up, every one.
    const details = [
      "Meenakshi",
      "Sundaram",
      "UHID48213377",
      "48213377",
      "9840012345",
      "Mylapore",
      "POL-7781",
      "Dengue",
      "2026-03-02",
      "02-03-2026",
      "07-03-2026",
    ];
    const page: PageRecord = {
      ...newPage(1, 1, "pdf"),
      results: { P1: { ok: true, why: null } },
      pdf: readPdfPage(
        pageOf([
          "LANTERN HILL HOSPITAL",
          "Patient Name: Meenakshi Sundaram",
          "UHID: UHID48213377",
          "Mobile: 9840012345",
          "14 Temple Tank Street, Mylapore",
          "Policy No: POL-7781-2290",
          "Diagnosis: Dengue fever",
          "Admission Date: 02-03-2026",
          "Discharge Date: 07-03-2026",
          {
            no: "No",
            date: "Date",
            name: "Particulars",
            qty: "Qty",
            rate: "Rate",
            amount: "Amount",
          },
          {
            no: "1",
            date: "03-03-2026",
            name: "Complete Blood Count",
            qty: "1",
            rate: "400.00",
            amount: "400.00",
          },
          { name: "Gross Total", amount: "400.00" },
        ]),
        firstPage,
      ),
    };
    const record = toRecord({
      bill: newBill("r"),
      pages: [page],
      items,
      feedback: {},
      codeHash: hash(code),
      pdfFiles: [1],
    })!;
    await save(record);
    const held = async () =>
      JSON.stringify([
        await rows("select * from bills"),
        await rows("select * from bill_lines"),
        await rows("select * from bill_findings"),
      ]);
    const before = await held();
    expect(await counts()).toMatchObject({ bills: 1, lines: 1 });
    for (const detail of [...details, code])
      expect(before.toLowerCase(), detail).not.toContain(detail.toLowerCase());
    expect(await jsonOf(await remove(hash(code)))).toEqual({ deleted: true });
    expect(await held()).toBe("[[],[],[]]");
  });
});

describe("S82 remove records in time", () => {
  test("S82.1 S82.2 the job removes a record 84 days old, and running it twice changes nothing", async () => {
    // Saved on 10 March. 1 June is 83 days later, and 2 June is 84.
    await save(built());
    for (const day of ["2026-06-01", "2026-06-01"]) {
      expect(await jsonOf(await daily(server(day)))).toEqual({
        removed: 0,
        added: 0,
      });
      expect(await counts()).toMatchObject({ bills: 1 });
    }
    expect(await jsonOf(await daily(server("2026-06-02")))).toEqual({
      removed: 1,
      added: 0,
    });
    await daily(server("2026-06-02"));
    expect(await counts()).toEqual(empty);
  });

  test("S82.3 after a missed run, the record is still gone by day 85", async () => {
    await save(built());
    // No run on 2 June, day 84. The next one is on day 85.
    await daily(server("2026-06-03"));
    expect(await counts()).toEqual(empty);
  });

  test("S82.2 only with the job's secret", async () => {
    await save(built());
    const at = server("2027-01-01");
    for (const secret of ["", "made-up-cron-secreT", "made-up-secret"])
      expect(await codeOf(await daily(at, secret))).toEqual([401, "BAD_TOKEN"]);
    expect((await daily({ ...at, cronSecret: "" }, "")).status).toBe(503);
    expect(await counts()).toMatchObject({ bills: 1 });
  });

  test("S82.4 no role of the public can read or call anything", async () => {
    try {
      for (const role of ["anon", "authenticated"]) {
        await database.db.exec(`reset role; set role ${role}`);
        for (const query of [
          "select * from bills",
          "select * from bill_lines",
          "select * from bill_findings",
          "select * from monthly_rates",
          "select delete_bill('00')",
          "select save_bill('{}')",
          "select daily_job('2026-01-01')",
        ])
          await expect(rows(query)).rejects.toThrow(/permission denied/);
      }
    } finally {
      await database.db.exec("reset role; set role service_role");
    }
  });

  test("S82.5 monthly rates only from 10 or more bills, and they hold no record", async () => {
    for (let i = 0; i < 9; i++) await save(built(`bill ${i}`));
    await daily(server("2026-04-01"));
    expect(await rows("select * from monthly_rates")).toEqual([]);
    await save(built("bill 9"));
    await daily(server("2026-04-02"));
    const rates = await rows("select * from monthly_rates");
    expect(rates).toMatchObject([
      { scope: "hospital", place: "lantern hill hospital", bills: 10 },
    ]);
    expect(Object.keys(rates[0]!)).not.toContain("code_hash");
  });
});
