import { wording } from "@bill-check/core";
import { discard, expect, heading, openUpload, stored, test } from "./support";

test("S8.7 discarding stops a worker and a slow request, and nothing arrives later", async ({
  page,
}) => {
  let answer = () => {};
  const waiting = new Promise<void>((done) => (answer = done));
  await page.route("**/icon.svg", async (route) => {
    await waiting;
    await route.fulfill({ body: "a late answer" }).catch(() => {});
  });
  await openUpload(page);
  await page.waitForFunction(() => window.testTools);
  const failed = page.waitForEvent("requestfailed", (request) =>
    request.url().endsWith("/icon.svg"),
  );
  const started = page.waitForRequest("**/icon.svg");
  await page.evaluate(() => {
    void window.testTools!.startWork("/icon.svg").then((result) => {
      sessionStorage.setItem("result", result);
    });
  });
  await started;
  await expect.poll(() => page.workers().length).toBe(1);

  // Holds the page that opens next, so only discarding itself can have stopped the work.
  let open = () => {};
  const held = new Promise<void>((done) => (open = done));
  await page.route("/", async (route) => {
    await held;
    await route.continue();
  });
  // Not awaited yet: the last tap may wait for that page to open, and it opens only after the checks below.
  const discarded = discard(page);
  await failed;
  await expect.poll(() => page.workers().length).toBe(0);

  answer();
  open();
  await discarded;
  await expect(heading(page)).toHaveText(wording.start.heading);
  await expect(page.getByText(wording.erased)).toBeVisible();
  expect(await stored(page)).toMatchObject({
    sessionStorage: { result: "stopped" },
    "bill-check checks": [],
    "bill-check pages": [],
  });
});

test("S8.3 S8.5 a saved page is erased, also the page of another tab", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await openUpload(tab);
    await tab.waitForFunction(() => window.testTools);
    await tab.evaluate(() =>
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
  }
  expect((await stored(page))["bill-check pages"]).toHaveLength(2);
  await discard(page);
  await expect(page.getByText(wording.erased)).toBeVisible();
  await expect(other.getByText(wording.erased)).toBeVisible();
  expect((await stored(page))["bill-check pages"]).toEqual([]);
});
