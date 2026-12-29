import { wording } from "@bill-check/core";
import { discard, expect, openUpload, stored, test } from "./support";

/** Keeps every write to the storage busy, as on a slow phone, until the page is left. */
const slowWrites = () => {
  const put = IDBObjectStore.prototype.put;
  Object.assign(window, { slow: false });
  IDBObjectStore.prototype.put = function (...all) {
    const request = put.apply(this, all as Parameters<typeof put>);
    const busy = () => {
      if (!(window as unknown as { slow: boolean }).slow) return;
      this.count().onsuccess = busy;
    };
    busy();
    return request;
  };
};

test("S12.1 a real save that takes too long is cancelled, and a reload does not bring it back", async ({
  page,
}) => {
  await page.addInitScript(slowWrites);
  await openUpload(page);
  await page.waitForFunction(() => window.testTools);
  const before = await page.evaluate(() => window.testTools!.vault.open());
  const result = await page.evaluate(async () => {
    Object.assign(window, { slow: true });
    const controller = new AbortController();
    setTimeout(() => controller.abort(new Error("too slow")), 300);
    const saved = window
      .testTools!.vault.save({ changed: true }, controller.signal)
      .then(
        () => "saved",
        () => "cancelled",
      );
    const outcome = await saved;
    Object.assign(window, { slow: false });
    return outcome;
  });
  expect(result).toBe("cancelled");
  await page.reload();
  await page.waitForFunction(() => window.testTools);
  expect(await page.evaluate(() => window.testTools!.vault.open())).toEqual(
    before,
  );
});

test("S12.2 a discard while something is being saved erases everything, and is not called failed", async ({
  page,
}) => {
  await page.addInitScript(slowWrites);
  await openUpload(page);
  await page.evaluate(() => Object.assign(window, { slow: true }));
  // "← Back" saves, and that save stays busy.
  await page.getByRole("button", { name: wording.back }).click();
  await discard(page);
  await expect(page.getByText(wording.erased)).toBeVisible();
  const all = await stored(page);
  expect(all["bill-check checks"]).toEqual([]);
});
