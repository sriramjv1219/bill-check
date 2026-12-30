import {
  amountInQuestion,
  checkScreen,
  points,
  rupees,
  runChecks,
  sayCheck,
  wording,
  type Template,
} from "@bill-check/core";
import { answers } from "../lib/test-tools/bills";
import { billOfKey } from "../lib/test-tools/check-bills";
import { billFile, readBill } from "./bills";
import { button, expect, heading, test } from "./support";

// S42 as a family sees it. The 30 PDF bills are read in the browser with no AI, and must give the points that their
// answer keys give directly. score.test.ts compares those points with the expected findings of each key.

const pdfs = answers("60").filter(({ kind }) => kind === "pdf");

const titleOf = (count: number) =>
  count ? sayCheck.points(count) : checkScreen.none;

for (const key of pdfs)
  test(`S42.6 ${key.bill} gives its points in the browser`, async ({
    page,
    watch,
  }) => {
    const bill = billOfKey(key);
    const { findings } = runChecks(bill);
    await readBill(page, [billFile(key.files[0]!)]);
    await expect(heading(page)).toHaveText(titleOf(findings.length), {
      timeout: 15_000,
    });
    const cards = page.locator("li > button:not([aria-haspopup])");
    await expect(cards).toHaveCount(findings.length);
    const shown = await cards.allInnerTexts();
    // A PDF prints its section headings in capitals, and names the page that has the rows of a subtotal. A key
    // does neither.
    const plain = (text: string) =>
      text.toLowerCase().replace(/page \d+: the rows/, "the rows");
    // In the order of the list, so that the class and the order are compared too.
    for (const [i, finding] of findings.entries()) {
      const [{ template, values }] = finding.cases as [
        (typeof finding.cases)[number],
      ];
      expect(plain(shown[i]!)).toContain(
        plain(points[template as Template].what(values)),
      );
      expect(shown[i]).toContain(rupees(finding.atStakePaise));
      expect(shown[i]).toContain(checkScreen.classes[finding.class]);
    }
    if (findings.length)
      await expect(
        page.getByText(checkScreen.totalAtStake).locator("xpath=.."),
      ).toContainText(rupees(amountInQuestion(findings, bill.lines)));
    // Nothing left the phone.
    expect(watch.sent).toEqual([]);
  });

/** A point about one row, so that setting that row right takes the point away. */
const oneRow = ({ checkId, lineIds }: { checkId: string; lineIds: string[] }) =>
  checkId === "CAL-01" && lineIds.length === 1;
const withPoint = pdfs.find((key) =>
  runChecks(billOfKey(key)).findings.some(oneRow),
)!;

test("S42.3 S42.5 S43.1 S44 a point is opened, marked, and goes when its line is set right", async ({
  page,
}) => {
  const bill = billOfKey(withPoint);
  const { findings } = runChecks(bill);
  const finding = findings.find(oneRow)!;
  const line = bill.lines.find(({ id }) => id === finding.lineIds[0])!;
  const [{ template, values }] = finding.cases as [
    (typeof finding.cases)[number],
  ];
  const sentence = points[template as Template].what(values);
  const card = page.locator("li > button").filter({ hasText: sentence });

  await readBill(page, [billFile(withPoint.files[0]!)]);
  await card.click({ timeout: 15_000 });
  await expect(page.getByText(points.quantityRate.ask)).toBeVisible();
  await button(page, checkScreen.willAsk).click();
  await expect(
    page.getByRole("button", { name: checkScreen.willAsk }),
  ).toHaveAttribute("aria-pressed", "true");
  await button(page, checkScreen.backToPoints).click();
  await expect(card).toContainText(checkScreen.willAsk);

  // The mark is kept after a reload.
  await page.reload();
  await expect(card).toContainText(checkScreen.willAsk, { timeout: 15_000 });

  await card.click();
  await page.getByRole("button", { name: checkScreen.correct }).first().click();
  const right = (line.qtyMilli! * line.ratePaise!) / 1000;
  await page
    .getByLabel(checkScreen.fields.amount)
    .fill((right / 100).toFixed(2));
  await button(page, checkScreen.save).click();
  // Back on the list, which is shown only once the change is saved.
  await expect(button(page, checkScreen.seeLines)).toBeVisible();
  // The list can gain a point: the subtotal of the bill may have counted the wrong figure.
  await expect(card).toHaveCount(0);

  // So is the correction.
  await page.reload();
  await expect(button(page, checkScreen.seeLines)).toBeVisible({
    timeout: 15_000,
  });
  await expect(card).toHaveCount(0);
});

test("S42.7 S43.1 every line can be seen, and a billing word explained", async ({
  page,
}) => {
  await readBill(page, [billFile(withPoint.files[0]!)]);
  await button(page, checkScreen.seeLines).click({ timeout: 15_000 });
  await expect(heading(page)).toHaveText(wording.firstLook.lines.heading);
  await expect(page.getByText(checkScreen.linesNote)).toBeVisible();
  const word = page.locator('li button[aria-haspopup="dialog"]').first();
  await word.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await button(page, wording.close).click();
  await button(page, checkScreen.backToCheck).click();
  await button(page, checkScreen.addPages).click();
  await expect(heading(page)).toHaveText(wording.upload.heading);
});
