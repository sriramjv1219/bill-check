import { join } from "node:path";
import type { Page } from "@playwright/test";
import { pageProblems, sayPages } from "@bill-check/core/pages";
import { answers } from "../lib/test-tools/bills";
import { loadReadings } from "../lib/test-tools/readings";
import type { Forced, MadeUpReading } from "../lib/test-tools/forced";
import { billFile, force, readBill, resultHeading, takeSent } from "./bills";
import { fitsAndIsAccessible, isLargeEnough } from "./screen-checks";
import { button, expect, heading, test } from "./support";

// S65.2: every page problem in the browser, as PDF and as photos, on both routes, with AI help, without it, and with
// AI that ends halfway. Each complete look-alike reaches its result with no question.
// Not tried: AI reading these pages on the "ai_first" route, because the made-up AI does not know these bills.

const text = pageProblems;
const saved = loadReadings("pages").pages;
const readingsOf = (names: string[]) =>
  Object.fromEntries(
    names.flatMap((name) => {
      const found = saved.get(name);
      if (!found) return [];
      const { paddle, tesseract, ink } = found;
      const reading: MadeUpReading = { paddle, tesseract, ink };
      return [[billFile(name).buffer.length, reading]];
    }),
  );

type Ask = { ask: string };
const questions: Record<string, { heading: RegExp; goOn: string | null }> = {
  two_bills: {
    heading: new RegExp(`^${text.twoBills.replace("?", "\\?")}$`),
    goOn: text.oneBill,
  },
  same_page: { heading: /look the same$/, goOn: text.different },
  missing: { heading: /missing/, goOn: text.noPage },
  order: {
    heading: new RegExp(text.whichFirst.replace("?", "\\?")),
    goOn: null,
  },
  summary_bill: {
    heading: new RegExp(text.summaryHeading),
    goOn: text.without,
  },
  not_bill: { heading: new RegExp(sayPages.notABill(4)), goOn: text.keepIt },
  every_page: {
    heading: new RegExp(text.everyPage.replace("?", "\\?")),
    goOn: text.notSure,
  },
};

const ways: Record<string, Forced> = {
  "AI helps": {},
  "AI is blocked": { say: "DAILY_LIMIT" },
  "AI ends halfway": {
    answers: [null, ...Array<"COST_LIMIT">(40).fill("COST_LIMIT")],
  },
};

/** Where the pictures of the questions go. They are not committed. */
const shots = process.env.BILL_CHECK_SHOTS;

async function answerAll(page: Page) {
  // At most one question after the first: an answer can show the next one.
  for (let i = 0; i < 4; i++) {
    const now = (await heading(page).textContent()) ?? "";
    if (resultHeading.test(now)) return;
    const found = Object.values(questions).find((one) => one.heading.test(now));
    if (!found) return;
    if (found.goOn) await button(page, found.goOn).click();
    else await page.getByRole("button", { name: text.thisOne }).first().click();
    await expect(heading(page)).not.toHaveText(now, { timeout: 20_000 });
  }
}

for (const key of answers("pages")) {
  const ask = (key as unknown as { ask: Ask[] }).ask[0]?.ask;
  const photo = key.files[0]!.endsWith(".jpg");
  // PDF text needs no AI, so one way is enough for it.
  const tried: [string, "device_first" | "ai_first", string][] = photo
    ? (["device_first", "ai_first"] as const).flatMap((route) =>
        Object.keys(ways)
          .filter((way) => route === "device_first" || way !== "AI helps")
          .map((way): [string, "device_first" | "ai_first", string] => [
            `, ${route}: ${way}`,
            route,
            way,
          ]),
      )
    : [["", "device_first", "AI helps"]];
  for (const [name, route, way] of tried)
    test(`S65.2 ${key.bill}${name}`, async ({ page, watch, baseURL }, {
      project,
    }) => {
      test.setTimeout(90_000);
      await force(page, {
        route,
        ...(photo && { readings: readingsOf(key.files) }),
        ...ways[way],
      });
      await readBill(page, key.files.map(billFile));
      const expected = ask ? questions[ask]!.heading : resultHeading;
      // A page that nobody could read is allowed when AI cannot help: it is never a page problem (S55.5).
      const either =
        way === "AI helps"
          ? expected
          : new RegExp(
              `${expected.source}|${resultHeading.source}|hard to read|could not read`,
              "i",
            );
      await expect(heading(page)).toHaveText(either, { timeout: 60_000 });
      const shown = (await heading(page).textContent())!;
      if (ask && questions[ask]!.heading.test(shown)) {
        if (way === "AI helps" && route === "device_first") {
          await fitsAndIsAccessible(page);
          await isLargeEnough(page);
          if (shots)
            await page.screenshot({
              path: join(shots, `${key.bill}, ${project.name}.png`),
              fullPage: true,
            });
        }
        await answerAll(page);
      }
      takeSent(watch, baseURL!);
    });
}
