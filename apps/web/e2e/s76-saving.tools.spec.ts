import type { Page, Request } from "@playwright/test";
import { checkScreen, runChecks, wording } from "@bill-check/core";
import { savingWords } from "@bill-check/core/saving-words";
import { paperWords } from "@bill-check/core/papers";
import { inGroups, toCode } from "@bill-check/core/record-code";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { readBack } from "../lib/papers/read-back";
import { answers } from "../lib/test-tools/bills";
import { billOfKey } from "../lib/test-tools/check-bills";
import {
  atFirstLook,
  billFile,
  force,
  openCheck,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import { fitsAndIsAccessible, isLargeEnough } from "./screen-checks";
import { button, expect, heading, openUpload, test } from "./support";

// F7: from the report to a saved copy, and deleting it. The bills are made up, and the server and database are the
// ones of the test build.

const key = answers("60").find(
  (one) => one.kind === "pdf" && runChecks(billOfKey(one)).findings.length > 1,
)!;

const { choose, papers, names, leaving, finished } = paperWords;
const {
  leaving: ask,
  save,
  failed,
  code: codeScreen,
  delete: remove,
} = savingWords;

async function toPapers(page: Page, files = [key.files[0]!]) {
  await readBill(page, files.map(billFile));
  // A bill with a photo opens its first look, and the bill check is behind a button there.
  await atFirstLook(page, 60_000);
  await openCheck(page);
  await button(page, choose.open).click({ timeout: 15_000 });
  await page.getByRole("button", { name: checkScreen.willAsk }).first().click();
  await button(page, choose.done).click();
  await expect(heading(page)).toHaveText(papers.heading);
}

async function toLeaving(page: Page) {
  await button(page, papers.finish).click();
  await expect(heading(page)).toHaveText(leaving.heading);
}

async function toSave(page: Page) {
  await toPapers(page);
  await toLeaving(page);
  await button(page, ask.next).click();
  await expect(heading(page)).toHaveText(save.heading);
}

const tick = (page: Page) => page.getByText(save.agree).click();

async function saved(page: Page) {
  await tick(page);
  await button(page, save.save).click();
  await expect(heading(page)).toHaveText(codeScreen.heading);
  return (await page.getByText(/^([0-9A-Z]{4}-){6}[0-9A-Z]{2}$/).innerText())!;
}

/** What screenshots are for the founder to look at, kept out of Git. */
async function shot(page: Page, name: string) {
  const folder = process.env.SHOTS;
  if (folder)
    await page.screenshot({
      path: join(
        folder,
        `${test.info().project.name.split(",")[0]}-${name}.png`,
      ),
      fullPage: true,
    });
}

async function checkScreenOf(page: Page, name: string) {
  await fitsAndIsAccessible(page);
  await isLargeEnough(page);
  await shot(page, name);
}

/** The bodies of what is sent to save or delete. */
function bodiesOf(page: Page) {
  const bodies: string[] = [];
  page.on("request", (request: Request) => {
    if (/\/records(\/delete)?$/.test(request.url()))
      bodies.push(request.postData()!);
  });
  return bodies;
}

const reportOf = async (page: Page) => {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button(page, `${papers.download} ${names.report}`).click(),
  ]);
  return JSON.stringify(
    await readBack(new Uint8Array(await readFile(await file.path()))),
  );
};

test("S76.1 S76.2 S76.3 S77.1 the optional questions stay on the phone, also after a reload", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await toPapers(page);
  // S77.1: nothing asks for storage before this screen.
  await expect(page.getByText(save.agree)).toBeHidden();
  await toLeaving(page);
  await expect(page.getByText(ask.optional)).toBeVisible();
  await expect(page.locator("[aria-pressed=true]")).toHaveCount(0);
  await page.getByText(ask.rate).click();
  const wrong = page.getByRole("button", { name: ask.ratings.wrong }).first();
  await wrong.click();
  await expect(wrong).toHaveAttribute("aria-pressed", "true");
  await wrong.click();
  await expect(wrong).toHaveAttribute("aria-pressed", "false");
  await wrong.click();
  const score = (question: string, n: string) =>
    page
      .getByRole("group", { name: question })
      .getByRole("button", { name: n, exact: true });
  await score(ask.usefulness, "4").click();
  await score(ask.recommend, "0").click();
  await page.getByLabel(ask.plan).selectOption({ label: ask.plans.letter });
  await checkScreenOf(page, "1-before-you-go");
  await page.reload();
  await expect(score(ask.usefulness, "4")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(score(ask.recommend, "0")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByLabel(ask.plan)).toHaveValue("letter");
  await page.getByText(ask.rate).click();
  await expect(wrong).toHaveAttribute("aria-pressed", "true");
  await button(page, ask.next).click();
  await page.getByRole("button", { name: wording.back }).click();
  await expect(page.getByLabel(ask.plan)).toHaveValue("letter");
  // Nothing was sent: the watch fails a test that sends anything.
});

test("S77.2 S77.3 S77.4 without consent nothing is sent and nothing is kept", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await toSave(page);
  await expect(page.getByText(save.kept)).toBeVisible();
  await expect(page.getByText(save.never)).toBeVisible();
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await checkScreenOf(page, "2-may-we-keep-a-copy");
  await button(page, save.save).click();
  await expect(page.getByText(save.tick)).toBeVisible();
  // In view, and not behind the buttons at the bottom.
  const message = (await page.getByText(save.tick).boundingBox())!;
  const bar = (await page.locator("footer").last().boundingBox())!;
  expect(message.y).toBeGreaterThan(0);
  expect(message.y + message.height).toBeLessThanOrEqual(bar.y);
  await page.screenshot({
    path: `${process.env.SHOTS || test.info().outputDir}/${test.info().project.name.split(",")[0]}-2b-please-tick-as-seen.png`,
  });
  await checkScreenOf(page, "2b-please-tick");
  await button(page, save.skip).click();
  await expect(heading(page)).toHaveText(finished.heading);
  await expect(page.getByText(finished.noCopy)).toBeVisible();
});

test("S77.5 S78.1 S78.3 S78.4 S78.5 S80.3 S83.1 S83.2 a copy is saved once, and the code stays", async ({
  page,
  context,
  watch,
  baseURL,
}) => {
  test.setTimeout(90_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const bodies = bodiesOf(page);
  await toPapers(page);
  const before = await reportOf(page);
  await toLeaving(page);
  await button(page, ask.next).click();
  const code = await saved(page);
  expect(toCode(code)).not.toBeNull();
  expect(takeSent(watch, baseURL!)).toEqual(["sessions", "records"]);
  await checkScreenOf(page, "3-keep-this-code");
  // S78.3: only the hash of the code is sent.
  expect(bodies[0]).not.toContain(toCode(code)!);
  expect(bodies[0]).not.toContain(code);
  await button(page, codeScreen.copy).click();
  await expect(page.getByText(codeScreen.copied)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);

  await page.reload();
  await expect(heading(page)).toHaveText(codeScreen.heading);
  await expect(page.getByText(code)).toBeVisible();
  await button(page, wording.menu.title).click();
  await button(page, wording.discard.action).click();
  await expect(page.getByText(savingWords.discard.saved)).toBeVisible();
  await shot(page, "4-discard-after-saving");
  await button(page, wording.discard.keep).click();
  await button(page, codeScreen.finish).click();
  await expect(heading(page)).toHaveText(finished.heading);
  await expect(page.getByText(savingWords.finished.saved)).toBeVisible();
  await expect(page.getByText(finished.noCopy)).toBeHidden();
  await checkScreenOf(page, "5-finished-saved");
  expect(before.length).toBeGreaterThan(100);
});

test("S77.5 the report is the same after a copy is saved", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(90_000);
  await toPapers(page);
  const before = await reportOf(page);
  await toLeaving(page);
  await button(page, ask.next).click();
  await saved(page);
  takeSent(watch, baseURL!);
  await page.evaluate(() => window.testTools!.check.openPaper("papers"));
  await expect(heading(page)).toHaveText(papers.heading);
  expect(await reportOf(page)).toBe(before);
  // S78.5: no second code for this check.
  await toLeaving(page);
  await button(page, ask.next).click();
  await expect(heading(page)).toHaveText(codeScreen.heading);
});

test("S77.6 S77.7 S78.2 S83.3 no answer: the code is shown, and one code is used for every try", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(90_000);
  const bodies = bodiesOf(page);
  // The copy arrives, and the answer is lost.
  await page.route("**/api/v1/records", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await toSave(page);
  await tick(page);
  await button(page, save.save).click();
  await expect(heading(page)).toHaveText(failed.heading);
  await expect(page.getByText(failed.text)).toBeVisible();
  await expect(page.getByText(/^([0-9A-Z]{4}-){6}/)).toHaveCount(0);
  await checkScreenOf(page, "6-could-not-save");
  await page.reload();
  await expect(heading(page)).toHaveText(failed.heading);
  await button(page, wording.menu.title).click();
  await button(page, wording.discard.action).click();
  await expect(page.getByRole("dialog")).not.toContainText("copy");
  await shot(page, "7-discard-no-answer");
  await button(page, wording.discard.keep).click();

  await page.unroute("**/api/v1/records");
  await button(page, failed.again).click();
  await expect(heading(page)).toHaveText(codeScreen.heading);
  const [first, second] = bodies.map((body) => JSON.parse(body).code_hash);
  expect(second).toBe(first);
  takeSent(watch, baseURL!);
});

test("S77.6 S83.2 a clear no keeps nothing, and finishing says so", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(60_000);
  await page.route("**/api/v1/records", (route) =>
    route.fulfill({ status: 503, json: { error: { code: "BUSY" } } }),
  );
  await toSave(page);
  await tick(page);
  await button(page, save.save).click();
  await expect(heading(page)).toHaveText(failed.heading);
  await expect(page.getByText(failed.text)).toBeVisible();
  await button(page, failed.finish).click();
  await expect(page.getByText(finished.noCopy)).toBeVisible();
  takeSent(watch, baseURL!);
});

test("S83.2 no answer, then finishing: no copy is said to be kept", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(60_000);
  await page.route("**/api/v1/records", (route) => route.abort());
  await toSave(page);
  await tick(page);
  await button(page, save.save).click();
  await button(page, failed.finish).click();
  await expect(page.getByText(finished.noCopy)).toBeVisible();
  takeSent(watch, baseURL!);
});

test("S85.4 discarding while a save is on its way stays discarded", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(60_000);
  let answer = () => {};
  await page.route("**/api/v1/records", async (route) => {
    await new Promise<void>((done) => (answer = done));
    await route.abort().catch(() => {});
  });
  await toSave(page);
  await tick(page);
  await button(page, save.save).click();
  await expect(page.getByText(save.saving)).toBeVisible();
  await button(page, wording.menu.title).click();
  await button(page, wording.discard.action).click();
  await expect(page.getByRole("dialog")).not.toContainText("copy");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: wording.discard.action, exact: true })
    .click();
  await expect(page.getByText(wording.erased)).toBeVisible();
  answer();
  await expect(page.getByText(wording.erased)).toBeVisible();
  takeSent(watch, baseURL!);
});

test("S81.1 S81.2 S81.3 S81.4 the code deletes the copy, and only the right one", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(90_000);
  await toSave(page);
  const code = await saved(page);
  await button(page, codeScreen.finish).click();
  await expect(heading(page)).toHaveText(finished.heading);
  await page.goto("/");
  await page.getByRole("link", { name: remove.open }).click();
  await expect(heading(page)).toHaveText(remove.open);
  await checkScreenOf(page, "8-delete");
  const field = page.getByLabel(remove.label);
  const other = inGroups("0".repeat(26));
  await field.fill(other);
  await button(page, remove.action).click();
  await expect(page.getByText(remove.wrong)).toBeVisible();
  await checkScreenOf(page, "9-wrong-code");
  // Without dashes, with spaces and in small letters.
  await field.fill(` ${code.replaceAll("-", " ").toLowerCase()} `);
  await button(page, remove.action).click();
  await expect(heading(page)).toHaveText(remove.done);
  await expect(page.getByText(remove.nothing)).toBeVisible();
  await checkScreenOf(page, "10-deleted");
  await button(page, remove.backToStart).click();
  await expect(heading(page)).toHaveText(wording.start.heading);
  // It is gone. The screen starts empty again, with no code left on it.
  await page.getByRole("link", { name: remove.open }).click();
  await expect(field).toHaveValue("");
  await field.fill(code);
  await button(page, remove.action).click();
  await expect(page.getByText(remove.wrong)).toBeVisible();
  takeSent(watch, baseURL!);
});

test("S81.1 S81.5 from the Menu an open check stays, and an unreachable server deletes nothing", async ({
  page,
  watch,
  baseURL,
}) => {
  await openUpload(page);
  await button(page, wording.menu.title).click();
  await button(page, remove.open).click();
  await expect(heading(page)).toHaveText(remove.open);
  await page.getByRole("button", { name: wording.back }).click();
  await expect(heading(page)).toHaveText(wording.upload.heading);
  await button(page, wording.menu.title).click();
  await button(page, remove.open).click();
  await page.route("**/api/v1/sessions", (route) => route.abort());
  await page.getByLabel(remove.label).fill("0".repeat(26));
  await button(page, remove.action).click();
  await expect(page.getByText(remove.unreachable)).toBeVisible();
  await shot(page, "11-delete-unreachable");
  takeSent(watch, baseURL!);
});

test("S85.2 the new screens at 200% zoom and with the keyboard", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(90_000);
  // A desktop window at 200% is as wide as half of it.
  await page.setViewportSize({ width: 640, height: 360 });
  await toPapers(page);
  await toLeaving(page);
  await fitsAndIsAccessible(page);
  await page.getByText(ask.rate).press("Enter");
  await page
    .getByRole("button", { name: ask.ratings.helpful })
    .first()
    .press("Enter");
  await button(page, ask.next).press("Enter");
  await fitsAndIsAccessible(page);
  await page.getByRole("checkbox").press("Space");
  await button(page, save.save).press("Enter");
  await expect(heading(page)).toHaveText(codeScreen.heading);
  await fitsAndIsAccessible(page);
  await page.goto("/delete");
  await page.getByLabel(remove.label).fill("wrong");
  await page.getByLabel(remove.label).press("Enter");
  await expect(page.getByText(remove.wrong)).toBeVisible();
  await fitsAndIsAccessible(page);
  takeSent(watch, baseURL!);
});

test("S78.5 after a copy is deleted, no second one is offered", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(90_000);
  await toSave(page);
  const code = await saved(page);
  await button(page, wording.menu.title).click();
  await button(page, remove.open).click();
  await page.getByLabel(remove.label).fill(code);
  await button(page, remove.action).click();
  await expect(heading(page)).toHaveText(remove.done);
  await button(page, remove.backToCheck).click();
  await expect(heading(page)).toHaveText(remove.done);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await checkScreenOf(page, "12-deleted-from-this-check");
  await button(page, leaving.finish).click();
  await expect(page.getByText(finished.noCopy)).toBeVisible();
  takeSent(watch, baseURL!);
});

test("S85.2 a save that fails takes the focus to what is said, and a try again stays there", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(90_000);
  // The saves that the server has, each waiting for its answer.
  const waiting: (() => void)[] = [];
  await page.route("**/api/v1/records", async (route) => {
    await new Promise<void>((done) => waiting.push(done));
    await route.abort();
  });
  const answer = async () => {
    await expect.poll(() => waiting.length).toBeGreaterThan(0);
    waiting.shift()!();
  };
  await toSave(page);
  await tick(page);
  await button(page, save.save).click();
  await expect(page.getByText(save.saving)).toBeVisible();
  await answer();
  await expect(heading(page)).toHaveText(failed.heading);
  await expect(heading(page)).toBeFocused();
  await page.reload();
  await expect(heading(page)).toHaveText(failed.heading);
  await button(page, failed.again).click();
  await expect(page.getByText(save.saving)).toBeVisible();
  await expect(heading(page)).toHaveText(failed.heading);
  await expect(button(page, failed.again)).toBeDisabled();
  // Leaving now would save an older screen over what the answer brings.
  await expect(page.getByRole("button", { name: wording.back })).toBeHidden();
  await answer();
  await expect(button(page, failed.again)).toBeEnabled();
  takeSent(watch, baseURL!);
});

test("S81.4 an answer that comes after the family left is not shown on the next visit", async ({
  page,
  watch,
  baseURL,
}) => {
  await openUpload(page);
  let answer = () => {};
  let answered = false;
  await page.route("**/api/v1/records/delete", async (route) => {
    await new Promise<void>((done) => (answer = done));
    await route.continue();
    answered = true;
  });
  const open = async () => {
    await button(page, wording.menu.title).click();
    await button(page, remove.open).click();
    await expect(heading(page)).toHaveText(remove.open);
  };
  await open();
  await page.getByLabel(remove.label).fill("0".repeat(26));
  const reply = page.waitForResponse("**/api/v1/records/delete");
  await button(page, remove.action).click();
  await expect(page.getByText(remove.deleting)).toBeVisible();
  await page.getByRole("button", { name: wording.back }).click();
  await expect(heading(page)).toHaveText(wording.upload.heading);
  answer();
  await reply;
  expect(answered).toBe(true);
  await open();
  await expect(page.getByLabel(remove.label)).toHaveValue("");
  await expect(page.getByText(remove.wrong)).toBeHidden();
  await expect(button(page, remove.action)).toBeEnabled();
  takeSent(watch, baseURL!);
});

const photoKey = answers("60").find(
  (one) => one.kind !== "pdf" && runChecks(billOfKey(one)).findings.length > 0,
)!;

test("S77.5 S79.1 a photo bill: the report is the same, and a copy of it is saved", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(150_000);
  // The phone is given what its readers would see, which saves a minute and shows the same.
  const photos = photoKey.files.map(billFile);
  await force(page, { readings: readingsOf(photos) });
  await toPapers(page, photoKey.files);
  const before = await reportOf(page);
  await toLeaving(page);
  await button(page, ask.next).click();
  await saved(page);
  await page.evaluate(() => window.testTools!.check.openPaper("papers"));
  expect(await reportOf(page)).toBe(before);
  takeSent(watch, baseURL!);
});

test("S78.4 a phone that refuses to copy is told to write the code down", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(90_000);
  await toSave(page);
  await saved(page);
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("no"));
  });
  await button(page, codeScreen.copy).click();
  await expect(page.getByText(codeScreen.notCopied)).toBeVisible();
  takeSent(watch, baseURL!);
});

test("S81.1 from the Menu on Consent, Back returns there", async ({ page }) => {
  await page.goto("/check");
  await expect(heading(page)).toHaveText(wording.consent.heading);
  await button(page, wording.menu.title).click();
  await button(page, remove.open).click();
  await expect(heading(page)).toHaveText(remove.open);
  await page.getByRole("button", { name: wording.back }).click();
  await expect(heading(page)).toHaveText(wording.consent.heading);
});

test("S81.1 S85.1 opened by itself, the delete screen goes back to Start and sends nothing", async ({
  page,
}) => {
  await page.goto("/delete");
  await page.getByRole("button", { name: wording.back }).click();
  await expect(heading(page)).toHaveText(wording.start.heading);
});
