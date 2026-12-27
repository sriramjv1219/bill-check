import { wording } from "@bill-check/core";
import { expect, heading, openUpload, test } from "./support";

const { idle, upload } = wording;

test("S9.5 work that makes progress is not idle, and counting starts when it ends", async ({
  page,
}) => {
  await page.clock.install();
  await openUpload(page);
  await page.waitForFunction(() => window.testTools);
  // Stands in for a slow download, for reading, or for waiting for the AI.
  await page.evaluate(() => {
    void window.testTools!.check.work.run(
      (_, progress) =>
        new Promise<void>((end) => Object.assign(window, { progress, end })),
    );
  });
  const call = (name: "progress" | "end") =>
    page.evaluate(
      (key) => (window as unknown as Record<string, () => void>)[key]!(),
      name,
    );
  const warning = page.getByRole("dialog", { name: idle.heading });
  for (let i = 0; i < 3; i++) {
    await page.clock.fastForward("20:00");
    await call("progress");
  }
  await expect(heading(page)).toHaveText(upload.heading);
  await expect(warning).toHaveCount(0);
  await page.clock.fastForward("20:00");
  await call("end");
  await page.clock.fastForward("24:50");
  await expect(warning).toHaveCount(0);
  await page.clock.fastForward("00:10");
  await expect(warning).toBeVisible();
});
