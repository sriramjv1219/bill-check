import AxeBuilder from "@axe-core/playwright";
import { expect, pages, test } from "./support";

for (const path of pages)
  test(`${path} fits the screen and is accessible`, async ({ page }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(sideways, "page scrolls sideways").toBe(false);

    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations).toEqual([]);
  });

for (const path of pages)
  test(`${path} has text of at least 16 pixels and buttons of at least 44`, async ({
    page,
  }) => {
    await page.goto(path);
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
        if (element.matches("a, button, input") && box.height < 44)
          found.push(`button ${box.height}: ${element.innerText}`);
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
