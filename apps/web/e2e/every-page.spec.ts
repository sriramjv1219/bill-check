import AxeBuilder from "@axe-core/playwright";
import { wording } from "@bill-check/core";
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

test("the outline of a selected button stands out from the page", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const button = page.getByRole("link", { name: wording.start.begin });
  await expect(button).toBeFocused();
  const contrast = () =>
    button.evaluate((element) => {
      // Paint the outline's colour on white, then compare the two as WCAG does.
      const outline = getComputedStyle(element)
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
        v / 255 <= 0.04045
          ? v / 255 / 12.92
          : ((v / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 1.05 / (0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05);
    });
  // The outline fades in.
  await expect.poll(contrast).toBeGreaterThanOrEqual(3);
});

for (const textSize of ["16px", "32px"])
  test(`the bottom bar never hides a selected field, with ${textSize} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto("/");
    // Start has no fields, so the test adds some. S2 brings the real ones.
    await page.evaluate((size) => {
      document.documentElement.style.fontSize = size;
      for (let i = 0; i < 12; i++) {
        const field = document.createElement("input");
        field.type = "checkbox";
        field.className = "size-6 shrink-0";
        document.querySelector("main")!.append(field);
      }
    }, textSize);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      const covered = await page.evaluate(() => {
        const box = document.activeElement!.getBoundingClientRect();
        return box.bottom >
          document.querySelector("footer")!.getBoundingClientRect().top
          ? `field ends at ${box.bottom}`
          : document.activeElement!.matches("input")
            ? ""
            : "no field selected";
      });
      expect(covered, `field ${i + 1}`).toBe("");
    }
  });

test("a selected button also shows in high contrast mode", async ({ page }) => {
  // This mode removes shadows and chooses its own border colours, so only a real outline is left.
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  const button = page.getByRole("link", { name: wording.start.begin });
  const outline = () =>
    button.evaluate((element) => {
      const { outlineStyle, outlineWidth } = getComputedStyle(element);
      return outlineStyle === "none" ? 0 : parseFloat(outlineWidth);
    });
  expect(await outline()).toBe(0);
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await expect.poll(outline).toBeGreaterThanOrEqual(2);
});
