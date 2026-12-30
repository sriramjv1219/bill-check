import { cutOutOf, judge, newBill } from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { photoKeys, readPhotos } from "../lib/test-tools/photo-bills";
import { photoRecord } from "../lib/test-tools/settled-photos";
import { billFile } from "./bills";
import { expect, test } from "./support";

// S49.7: the picture that would be sent, drawn from the photo by the real browser and read by a real reader. Where it is
// cut is tested on all made-up photos in lib/readers/cut-outs.test.ts.

const photos = [
  { name: "bill-004-page-02.jpg", how: "straight" },
  { name: "bill-049-page-07.jpg", how: "tilted" },
  { name: "bill-020-page-03.jpg", how: "tilted the other way" },
  { name: "sideways-left-photo-page-01.jpg", how: "on its left side" },
  { name: "sideways-photo-page-01.jpg", how: "on its right side" },
  { name: "upside-down-photo-page-01.jpg", how: "upside down" },
];

const digits = (text: string) => text.replace(/\D/g, "");

test("S49.7 a cut-out of a straight, a tilted and a turned photo holds the rows, and no others", async ({
  page,
}, { project }) => {
  test.skip(project.name.startsWith("desktop"), "once in a run is enough");
  test.setTimeout(120_000);
  await page.route("**/made-up-photo/*", (route) =>
    route.fulfill({
      contentType: "image/jpeg",
      body: billFile(route.request().url().split("/").at(-1)!).buffer,
    }),
  );
  await page.goto("/");
  await page.waitForFunction(() => window.testTools);

  const all = (["60", "more"] as const).flatMap((set) => {
    const pages = readPhotos(set);
    return photoKeys(set).flatMap(({ bill }) => {
      const own = pages.filter(({ key }) => key.bill === bill);
      return own.map((page, at) => ({ page, at, own }));
    });
  });
  for (const { name, how } of photos) {
    const { at, own } = all.find(({ page }) => page.file === name)!;
    const records = own.map(({ reading, seen }, i) => ({
      ...photoRecord(i + 1, reading),
      pose: seen.pose as { turn: 0 | 90 | 180 | 270; tilt: number },
    }));
    const seen = judge(newBill("test"), records, items)!.seen![at]!;
    const middle = Math.floor(seen.rows.length / 2);
    const cut = cutOutOf(
      seen,
      records[at]!,
      { want: "rows", ids: [seen.rows[middle]!.id] },
      items,
    );
    const { words, bytes } = await page.evaluate(
      ([address, pose, parts]) =>
        window.testTools!.readCutOut(address, pose, parts!, 3000),
      [`/made-up-photo/${name}`, records[at]!.pose, cut.parts] as const,
    );
    expect(bytes, how).toBeLessThan(3_000_000);
    const amounts = seen.rows.map(({ figures }) =>
      String(figures.amount!.value),
    );
    const read = new Set(words.map(digits));
    const near = amounts.slice(Math.max(0, middle - 3), middle + 4);
    expect(read, how).toContain(amounts[middle]);
    expect(
      near.filter((amount) => read.has(amount)).length,
      how,
    ).toBeGreaterThanOrEqual(near.length - 1);
    const far = amounts.filter(
      (amount, i) => Math.abs(i - middle) > 4 && !near.includes(amount),
    );
    expect(
      far.filter((amount) => amount.length > 4 && read.has(amount)),
      how,
    ).toEqual([]);
  }
});

test("S49.7 a phone that draws nothing sends no empty picture", async ({
  page,
}) => {
  await page.route("**/made-up-photo/*", (route) =>
    route.fulfill({
      contentType: "image/jpeg",
      body: billFile("bill-004-page-02.jpg").buffer,
    }),
  );
  await page.goto("/");
  await page.waitForFunction(() => window.testTools);
  const said = await page.evaluate(async () => {
    const cut = () =>
      window
        .testTools!.readCutOut(
          "/made-up-photo/any",
          { turn: 0, tilt: 0 },
          [{ top: 10, bottom: 20 }],
          1000,
        )
        .then(
          () => "a picture",
          (error: Error) => error.constructor.name,
        );
    const { prototype } = CanvasRenderingContext2D;
    const { getImageData } = prototype;
    // Looking at a large picture needs memory too.
    prototype.getImageData = () => {
      throw new RangeError("out of memory");
    };
    const full = await cut();
    prototype.getImageData = getImageData;
    // Short of memory, a browser does this without saying so.
    prototype.drawImage = () => {};
    return [full, await cut()];
  });
  expect(new Set(said).size).toBe(1);
  expect(said).not.toContain("a picture");
  expect(said).not.toContain("RangeError");
});
