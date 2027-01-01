import { wording } from "@bill-check/core";
import { savingWords } from "@bill-check/core/saving-words";
import { button, expect, heading, test } from "./support";

// F7 Q4: assumed. The published site has nowhere to save a copy yet, so it offers none. This runs on both builds,
// and says something only about the published one.

test("S85.3 the published site offers no saving and has no delete screen", async ({
  page,
}) => {
  test.skip(test.info().project.name.includes("test build"));
  await page.goto("/");
  await expect(heading(page)).toHaveText(wording.start.heading);
  await expect(
    page.getByRole("link", { name: savingWords.delete.open }),
  ).toHaveCount(0);
  await button(page, wording.menu.title).click();
  await expect(page.getByText(savingWords.delete.open)).toHaveCount(0);
  // Asked for beside the page, so that the "not found" answer is not a console error.
  expect((await page.request.get("/delete")).status()).toBe(404);
});
