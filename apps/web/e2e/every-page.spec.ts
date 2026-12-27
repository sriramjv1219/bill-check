import type { Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { wording } from "@bill-check/core";
import { expect, heading, pages, screens, test } from "./support";

for (const [name, open] of Object.entries(screens))
  test(`${name} fits the screen and is accessible`, async ({ page }) => {
    await open(page);
    await expect(heading(page)).toBeVisible();

    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(sideways, "page scrolls sideways").toBe(false);

    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations).toEqual([]);
  });

for (const [name, open] of Object.entries(screens))
  test(`${name} has text of at least 16 pixels and buttons of at least 44`, async ({
    page,
  }) => {
    await open(page);
    await expect(heading(page)).toBeVisible();
    const tooSmall = await page.evaluate(() => {
      const found: string[] = [];
      for (const element of document.body.querySelectorAll<HTMLElement>("*")) {
        const box = element.getBoundingClientRect();
        if (!box.width || element.matches("script, style")) continue;
        const ownText = [...element.childNodes].some(
          (node) => node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim(),
        );
        const size = parseFloat(getComputedStyle(element).fontSize);
        if (ownText && size < 16)
          found.push(`text ${size}: ${element.innerText}`);
        // A radio button or tick box is tapped by its whole row.
        const target = element.matches("[role=radio], [role=checkbox]")
          ? element.closest("label")
          : element.matches("a, button")
            ? element
            : null;
        // A word inside a sentence is larger to tap than it looks: "after" adds to it, above and below.
        const { top, bottom } = getComputedStyle(element, "::after");
        const extra = element.matches("button")
          ? Math.max(0, -parseFloat(top) || 0) +
            Math.max(0, -parseFloat(bottom) || 0)
          : 0;
        const height = (target?.getBoundingClientRect().height ?? 44) + extra;
        if (height < 44) found.push(`button ${height}: ${element.innerText}`);
      }
      return found;
    });
    expect(tooSmall).toEqual([]);
  });

for (const path of pages)
  test(`${path} downloads at most 300 KB of JavaScript`, async ({ page }) => {
    const sizes: Promise<number>[] = [];
    page.on("requestfinished", (request) => {
      if (request.resourceType() === "script")
        sizes.push(request.sizes().then((size) => size.responseBodySize));
    });
    await page.goto(path, { waitUntil: "networkidle" });
    const total = (await Promise.all(sizes)).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(50_000);
    expect(total).toBeLessThan(300 * 1024);
  });

test("every page has its own title", async ({ page }) => {
  const titles: string[] = [];
  for (const path of pages) {
    await page.goto(path);
    titles.push(await page.title());
  }
  expect(new Set(titles).size, titles.join(", ")).toBe(pages.length);
});

test("a screen reader hears the new page after a move", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: wording.start.begin }).click();
  // Next.js announces the new title here. It stays silent if the title does not change.
  await expect(page.locator("next-route-announcer [aria-live]")).toContainText(
    wording.consent.heading,
  );
});

/** How much the outline of an element stands out from a white page, as WCAG measures it. */
const outlineContrast = (element: Locator) =>
  element.evaluate((e) => {
    const outline = getComputedStyle(e)
      .boxShadow.split(/,(?![^(]*\))/)
      .find((shadow) => / 3px/.test(shadow));
    if (!outline) return 0; // still fading in
    const colour = outline.match(/[a-z]+\([^)]*\)/)![0];
    const canvas = document.createElement("canvas").getContext("2d")!;
    canvas.fillStyle = "white";
    canvas.fillRect(0, 0, 1, 1);
    canvas.fillStyle = colour;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) =>
      v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
    );
    return 1.05 / (0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05);
  });

test("the outline of a selected button stands out from the page", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const button = page.getByRole("link", { name: wording.start.begin });
  await expect(button).toBeFocused();
  // The outline fades in.
  await expect.poll(() => outlineContrast(button)).toBeGreaterThanOrEqual(3);
});

test("the outline of a selected field stands out, with a message too", async ({
  page,
}) => {
  await page.goto("/check");
  const field = page.getByRole("checkbox", { name: wording.consent.agreement });
  await page.getByRole("radio").first().click();
  await page.keyboard.press("Tab");
  await expect(field).toBeFocused();
  await expect.poll(() => outlineContrast(field)).toBeGreaterThanOrEqual(3);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeFocused();
  await expect.poll(() => outlineContrast(field)).toBeGreaterThanOrEqual(3);
});

for (const textSize of ["16px", "32px"])
  test(`the bottom bar never hides a selected field, with ${textSize} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto("/check");
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = size;
    }, textSize);
    await page.getByRole("radio").nth(1).click();
    await page.evaluate(() => scrollTo(0, 0));
    await page.getByRole("radio").first().focus();
    for (const role of ["radio", "checkbox", "checkbox"]) {
      const selected = page.locator(":focus");
      await expect(selected).toHaveRole(role as "radio");
      const field = await selected.boundingBox();
      const bar = await page.getByRole("contentinfo").boundingBox();
      expect(field!.y + field!.height).toBeLessThanOrEqual(bar!.y);
      await page.keyboard.press("Tab");
    }
  });

test("a selected button or field also shows in high contrast mode", async ({
  page,
}) => {
  // This mode removes shadows and chooses its own border colours, so only a real outline is left.
  await page.emulateMedia({ forcedColors: "active" });
  const expectOutline = async (element: Locator) => {
    const outline = () =>
      element.evaluate((e) => {
        const { outlineStyle, outlineWidth } = getComputedStyle(e);
        return outlineStyle === "none" ? 0 : parseFloat(outlineWidth);
      });
    expect(await outline()).toBe(0);
    await page.keyboard.press("Tab");
    await expect(element).toBeFocused();
    await expect.poll(outline).toBeGreaterThanOrEqual(2);
  };
  await page.goto("/");
  await expectOutline(page.getByRole("button", { name: wording.menu.title }));
  await expectOutline(page.getByRole("link", { name: wording.start.begin }));
  await page.goto("/check");
  await expectOutline(page.getByRole("radio").first());
  await expectOutline(page.getByRole("checkbox").first());
});

test("a chosen answer also shows in high contrast mode", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/check");
  for (const field of [
    page.getByRole("radio").first(),
    page.getByRole("checkbox").first(),
  ]) {
    const before = await field.screenshot();
    await field.click();
    // Remove the outline, so any difference is the answer itself.
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await expect(field).toBeChecked();
    await page.waitForTimeout(300); // colours fade
    expect((await field.screenshot()).equals(before)).toBe(false);
  }
});
