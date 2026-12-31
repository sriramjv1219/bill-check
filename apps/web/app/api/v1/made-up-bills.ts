import { handleAllowance, handleRead, handleSession } from "@bill-check/server";
import { isTrusted, judge } from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { expect } from "vitest";
import { open } from "@/lib/check/made-up-reading";
import { scoreSheet } from "@/lib/test-tools/check-bills";
import { isPrinted } from "@/lib/test-tools/bills";
import { photoKeys, readPhotos, wanted } from "@/lib/test-tools/photo-bills";
import type { SavedPage } from "@/lib/test-tools/readings";
import { madeUpServer } from "./made-up-server";

// Reads a made-up photo bill as the app does, for tests: the phone sees what the real readers saw on its photos, and the
// made-up AI of the test build is its server.

const handlers = {
  sessions: handleSession,
  allowance: handleAllowance,
  read: handleRead,
};
type Say = { say?: string };
type Label = Record<string, unknown>;

const pages = new Map(
  (["60", "more", "photos"] as const).flatMap((set) =>
    readPhotos(set).map((page) => [page.file, page] as const),
  ),
);

async function readWithAi(
  files: string[],
  {
    label = {},
    says,
    sees = (file) => pages.get(file)!.seen,
  }: {
    label?: Label;
    says?: (count: number) => Say;
    sees?: (file: string) => SavedPage;
  } = {},
) {
  const bill = open(
    files.map((file) => `photo ${file}`),
    {
      sees: (reader, picture) => {
        const file = files.find((one) => picture.includes(one))!;
        const seen = sees(file);
        return { ...seen[reader], ink: seen.ink };
      },
    },
  );
  // The server takes only a JPEG. The made-up AI does not look into it.
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]);
  bill.phone.toSend = async () => jpeg;
  bill.phone.cutOut = async () => jpeg;
  let count = 0;
  const sent: { look: string; want?: string; why: string; page: number }[] = [];
  bill.phone.send = async (route, body, token, _, about) => {
    const request = body as unknown as (typeof sent)[number];
    if (route === "read") sent.push({ ...request, page: about!.file });
    const made = {
      ...label,
      ...says?.(++count),
      ...(about && {
        file: files[about.file - 1],
        page: about.at,
        half: about.half,
        parts: about.parts,
      }),
    };
    return handlers[route as keyof typeof handlers](
      new Request("http://localhost/api", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Sec-Fetch-Site": "same-origin",
          "x-made-up": JSON.stringify(made),
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify(body),
      }),
      madeUpServer,
    );
  };
  const goOn = async () => {
    expect(await bill.start()).toBe("done");
    expect(await bill.reading.run(undefined, "looks")).toBe("done");
    const { bill: record, pages: records } = bill.view();
    return { sent, record, judged: judge(record, records, items)! };
  };
  return { ...(await goOn()), opened: bill, goOn };
}

export const keys = (["60", "more", "photos"] as const).flatMap(photoKeys);
export const scored = async (
  key: (typeof keys)[number],
  how?: Parameters<typeof readWithAi>[1],
) => {
  const read = await readWithAi(key.files, how);
  const { checkBill: bill, findings, notRun } = read.judged;
  const lines = new Map(bill.lines.map((line) => [line.id, line]));
  return {
    ...read,
    key,
    bill,
    lineNo: (id: string) => lines.get(id)?.serial ?? 0,
    checked: { findings, notRun },
  };
};
export type Scored = Awaited<ReturnType<typeof scored>>;
export const sum = (bills: Scored[]) => {
  const sheet = Object.values(scoreSheet(bills));
  return {
    found: sheet.reduce((all, { found }) => all + found, 0),
    expected: sheet.reduce((all, { expected }) => all + expected, 0),
    extra: sheet.flatMap(({ extra }) => extra),
  };
};

/** Figures that are trusted although the paper says something else. */
export const wrongOf = ({ key, judged }: Scored) =>
  judged.seen!.flatMap(({ number, rows }) =>
    rows.flatMap((row) => {
      const line = key.lines.find(
        ({ no, page }) => no === row.serial && page === number,
      );
      if (!line) return [];
      return (["qty", "rate", "amount", "mrp"] as const).flatMap((name) => {
        const figure = row.figures[name];
        return isTrusted(figure) &&
          isPrinted(key, name) &&
          figure!.value !== wanted(line)[name]
          ? [`${key.bill} line ${line.no} ${name}: ${figure!.value}`]
          : [];
      });
    }),
  );
