import { rupees } from "@bill-check/core";
import {
  answer,
  atFirstLook,
  billFile,
  force,
  keepAllPages,
  logOf,
  openLines,
  readBill,
  takeSent,
} from "./bills";
import { expect, stored, test } from "./support";

// The real readers, on four kinds of photos, in every run. photos.test.ts does the same for all 233, from what the
// readers saw before.

const names = [
  "bill-004-page-01.jpg",
  "bill-012-page-01.jpg",
  "ruled-table-photo-page-01.jpg",
  "sideways-photo-page-01.jpg",
];

test("S22.1 S22.2 a good photo, a poor one, a ruled table and a sideways page are read on the phone", async ({
  page,
  watch,
  baseURL,
}, { project }) => {
  test.skip(project.name.startsWith("desktop"), "once in a run is enough");
  test.setTimeout(150_000);
  await force(page, {});
  await readBill(page, names.map(billFile));
  // The photos are of different bills.
  await keepAllPages(page, "two_bills", 140_000);

  const log = (await logOf(page)).filter((line) => !line.startsWith("send"));
  // Both at once. The page on its side is read once more by the second reader, the right way up.
  expect(log.map((line) => line.split(" ")[0])).toEqual([
    "start",
    "start",
    ...names.flatMap(() => ["paddle", "tesseract"]),
    "tesseract",
    "stop",
    "stop",
  ]);

  const read = await page.evaluate(() =>
    window
      .testTools!.check.getState()
      .reading!.pages.map(({ photo, pose }) => ({
        turn: pose!.turn,
        rows: photo!.rows.map(({ numbers, clear }) => ({
          amount: numbers.amount?.[0]?.value ?? null,
          clear: clear.includes("amount"),
        })),
      })),
  );
  for (const [i, name] of names.entries()) {
    const [bill, number] = name.split(/-page-|\.jpg/) as [string, string];
    const lines = answer(bill).lines.filter(
      (line) => line.page === Number(number),
    );
    const { rows } = read[i]!;
    expect(rows.length, name).toBeGreaterThan(lines.length * 0.9);
    const right = new Set(lines.map(({ amount }) => amount));
    const agreed = rows.filter(({ clear }) => clear);
    expect(agreed.length, name).toBeGreaterThan(lines.length * 0.6);
    for (const { amount } of agreed) expect(right, name).toContain(amount);
  }
  expect(read[3]!.turn % 180).toBe(90);
  const { amount } = answer("bill-004").lines[0]!;
  await openLines(page);
  await expect(page.getByText(rupees(amount)).first()).toBeVisible();
  takeSent(watch, baseURL!);

  // What the readers saw is locked too.
  expect(JSON.stringify(await stored(page))).not.toContain("Ward");
});
