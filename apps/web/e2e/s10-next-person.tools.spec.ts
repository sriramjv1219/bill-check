import { expect, openUpload, stored, test } from "./support";

test("S10.3 an old page of a bill, left by a closed tab, is erased too", async ({
  page,
  context,
}) => {
  await openUpload(page);
  await page.waitForFunction(() => window.testTools);
  await page.evaluate(() =>
    window.testTools!.vault.addFile(
      {
        name: "made-up bill.pdf",
        type: "application/pdf",
        pages: 1,
        password: false,
        small: null,
      },
      new Uint8Array(1000),
    ),
  );
  expect((await stored(page))["bill-check pages"]).toHaveLength(1);
  await page.close();
  await context.addInitScript(() => {
    const now = Date.now;
    Date.now = () => now() + 30 * 60_000;
  });
  const next = await context.newPage();
  await next.goto("/");
  await expect
    .poll(async () => (await stored(next))["bill-check pages"])
    .toEqual([]);
});
