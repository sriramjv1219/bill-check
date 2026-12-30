import type { Page } from "@playwright/test";
import {
  checkScreen,
  judge,
  secondLook,
  wording,
  type BillRecord,
  type PageRecord,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { scoreSheet } from "../lib/test-tools/check-bills";
import { photoKeys } from "../lib/test-tools/photo-bills";
import {
  atFirstLook,
  billFile,
  force,
  openCheck,
  pagesNow,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import type { Forced } from "../lib/test-tools/forced";
import { fitsAndIsAccessible } from "./screen-checks";
import { button, expect, heading, test } from "./support";

// S54.5: a good and a poor photo bill, from the first tap to the bill check, on both routes, with AI help, without it
// from the start, and with AI that ends halfway. The points are compared with the answer key.

const { firstLook } = wording;
const bills = { "a good": "bill-013", "a poor": "bill-053" };
const ways: Record<string, Forced> = {
  "AI helps": {},
  "AI is blocked from the start": { say: "DAILY_LIMIT" },
  "AI ends halfway": {
    answers: [null, ...Array<"COST_LIMIT">(40).fill("COST_LIMIT")],
  },
};

/** What the app keeps of the bill, judged once more here and compared with the answer key. */
async function scoreOf(page: Page, bill: string) {
  const kept = (await page.evaluate(() => {
    const { bill, pages } = window.testTools!.check.getState().reading!;
    return JSON.parse(JSON.stringify({ bill, pages }));
  })) as { bill: BillRecord; pages: PageRecord[] };
  const judged = judge(kept.bill, kept.pages, items)!;
  const lines = new Map(judged.checkBill.lines.map((line) => [line.id, line]));
  const key = photoKeys("60").find((one) => one.bill === bill)!;
  const sheet = scoreSheet([
    {
      key,
      bill: judged.checkBill,
      lineNo: (id: string) => lines.get(id)?.serial ?? 0,
      checked: judged,
    },
  ]);
  return {
    extra: Object.values(sheet).flatMap(({ extra }) => extra),
    points: judged.findings.length,
  };
}

for (const route of ["device_first", "ai_first"] as const)
  for (const [kind, bill] of Object.entries(bills))
    for (const [way, forced] of Object.entries(ways))
      test(`S54.5 ${kind} photo bill, ${route}: ${way}`, async ({
        page,
        watch,
        baseURL,
      }) => {
        test.setTimeout(60_000);
        const key = photoKeys("60").find((one) => one.bill === bill)!;
        const photos = key.files.map(billFile);
        await force(page, { route, readings: readingsOf(photos), ...forced });
        await readBill(page, photos);
        await atFirstLook(page, 40_000);
        const read = await pagesNow(page);
        // On both routes a page that AI does not read is read by the phone.
        for (const { results } of read)
          expect(results.O1?.ok || results.O3?.ok).toBe(true);
        if (way === "AI helps")
          expect(read.some(({ results }) => results.O3?.ok)).toBe(
            route === "ai_first" || kind === "a poor",
          );
        if (way !== "AI helps")
          await expect(
            page.getByText(firstLook.notChecked.heading),
          ).toBeVisible();
        await fitsAndIsAccessible(page);

        await openCheck(page);
        const { extra, points } = await scoreOf(page, bill);
        expect(extra).toEqual([]);
        await expect(heading(page)).toHaveText(
          points
            ? `${points} ${points === 1 ? "point" : "points"} you may want to ask about`
            : new RegExp(
                `^(${secondLook.notFinished}|${checkScreen.nonePart})$`,
              ),
        );
        await expect(
          page.getByText(checkScreen.classes.likely_error, { exact: true }),
        ).toHaveCount(0);
        await expect(button(page, checkScreen.seeLines)).toBeVisible();
        await fitsAndIsAccessible(page);

        const requests = takeSent(watch, baseURL!);
        if (route === "ai_first") expect(requests.length).toBeGreaterThan(0);
      });
