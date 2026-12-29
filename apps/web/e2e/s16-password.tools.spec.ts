import type { Page } from "@playwright/test";
import { say, wording } from "@bill-check/core";
import { pdf, png } from "./made-up-files";
import {
  addPages,
  button,
  expect,
  heading,
  openUpload,
  stored,
  test,
} from "./support";

const { back, password, upload } = wording;
const right = "Xq7-made-up";
const locked = pdf("locked.pdf", 2, { password: right });

const field = (page: Page) => page.getByLabel(password.label);
const rows = (page: Page) => page.getByRole("listitem");
const ask = async (page: Page) => {
  await openUpload(page);
  await addPages(page, upload.choosePdf, [locked, pdf("open.pdf")]);
  await expect(heading(page)).toHaveText(password.heading);
};

test("S16.1 S16.2 S16.3 S16.4 a protected PDF opens with its password, which is kept and sent nowhere", async ({
  page,
}) => {
  const seen: string[] = [];
  page.on("console", (message) => seen.push(message.text()));
  page.on("request", (request) =>
    seen.push(request.url() + (request.postData() ?? "")),
  );
  await ask(page);
  await expect(heading(page)).toBeFocused();
  await expect(page.getByText(password.text)).toBeVisible();
  await expect(page.getByText("locked.pdf")).toBeVisible();

  // Nothing typed is not a wrong password.
  await button(page, password.open).click();
  await expect(page.getByText(password.empty)).toBeInViewport({ ratio: 1 });
  await expect(field(page)).toBeFocused();

  await field(page).fill("wrong-Xq7");
  await button(page, password.open).click();
  await expect(page.getByText(password.wrong)).toBeInViewport({ ratio: 1 });
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("");

  await field(page).fill(right);
  await field(page).press("Enter");
  await expect(rows(page).locator("div")).toHaveText([
    `locked.pdf${say.pages(2)}`,
    `open.pdf${say.pages(1)}`,
  ]);

  seen.push(
    JSON.stringify(await stored(page)),
    await page.content(),
    await page.evaluate(() => JSON.stringify(history.state) + location.href),
  );
  for (const word of [right, "wrong-Xq7"])
    expect(seen.join("\n")).not.toContain(word);
  await page.reload();
  await expect(rows(page)).toHaveCount(2);
});

for (const [name, tap] of [
  [password.other, (page: Page) => button(page, password.other).click()],
  [back, (page: Page) => button(page, back).click()],
  [
    "a press of Enter on it",
    (page: Page) => button(page, password.other).press("Enter"),
  ],
] as const)
  test(`S16.3 "${name}" goes on without the protected PDF`, async ({
    page,
  }) => {
    await ask(page);
    await tap(page);
    await expect(heading(page)).toHaveText(upload.heading);
    await expect(rows(page).locator("div")).toHaveText([
      `open.pdf${say.pages(1)}`,
    ]);
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  });

test("S16.1 S17.4 a reload while the password is asked keeps the pages before it", async ({
  page,
}) => {
  await openUpload(page);
  await addPages(page, upload.choosePhotos, [png("a.png")]);
  await expect(rows(page)).toHaveCount(1);
  await addPages(page, upload.choosePdf, [locked]);
  await expect(heading(page)).toHaveText(password.heading);
  await page.reload();
  await expect(heading(page)).toHaveText(upload.heading);
  await expect(rows(page)).toHaveCount(1);
});
