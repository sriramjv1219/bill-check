import { wording } from "@bill-check/core";
import { expect, heading, screens, test } from "./support";

const { start, consent } = wording;

test("S1.1 S1.2 Start shows what the app does and does not do", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    start.heading,
  );
  await expect(page.getByRole("listitem")).toHaveText([...start.points]);
  for (const text of [start.intro, start.limitsHeading, start.limits])
    await expect(page.getByText(text)).toBeVisible();
});

test("S1.3 Consent is one tap from Start, and Back returns", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: start.begin }).click();
  await expect(page).toHaveURL("/check");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    consent.heading,
  );
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    start.heading,
  );
});

test("S1.3 Consent opens with the keyboard alone", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab"); // Menu
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: start.begin })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/check");
});

test('S1 "Check a bill" is in view without scrolling, on a small phone too', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 560 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: start.begin })).toBeInViewport({
    ratio: 1,
  });
  // The button must not hide the end of the text.
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const text = await page.getByText(start.limits).boundingBox();
  const bar = await page.getByRole("contentinfo").boundingBox();
  expect(text!.y + text!.height).toBeLessThanOrEqual(bar!.y);
});

for (const [name, open] of Object.entries(screens)) {
  test(`S1.4 ${name} asks for no details and links to no other website`, async ({
    page,
    baseURL,
  }) => {
    await open(page);
    await expect(heading(page)).toBeVisible();
    // Only choices are ever asked for: nothing to type in, on any F1 screen.
    await expect(
      page.locator(
        "textarea, select, [contenteditable], input:not([type=radio]):not([type=checkbox]):not([type=file]):not([type=password])",
      ),
    ).toHaveCount(0);
    const addresses = await page
      .locator("a[href], iframe[src], img[src]")
      .evaluateAll((all) =>
        all.map(
          (e) => (e as HTMLAnchorElement).href || (e as HTMLImageElement).src,
        ),
      );
    for (const address of addresses)
      expect(new URL(address).origin).toBe(baseURL);
  });

  test(`S1.5 ${name} is in English`, async ({ page }) => {
    await open(page);
    await expect(heading(page)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en-IN");
    // Letters from any other script, such as Devanagari or Telugu.
    expect(await page.locator("body").innerText()).not.toMatch(
      /(?!\p{Script=Latin})\p{L}/u,
    );
  });
}
