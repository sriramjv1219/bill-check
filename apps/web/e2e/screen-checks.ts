import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

// What has to be true of every screen, whatever it shows.

/** Nothing has to be scrolled sideways, and a screen reader can use it. */
export async function fitsAndIsAccessible(page: Page) {
  // A button that can be used again fades in. Only what turns for as long as it is there has no end.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(({ effect }) => effect?.getTiming().iterations !== Infinity)
        .map(({ finished }) => finished.catch(() => {})),
    ),
  );
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(sideways, "page scrolls sideways").toBe(false);

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
}

/** Text of at least 16 pixels, and buttons of at least 44. */
export async function isLargeEnough(page: Page) {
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
}
