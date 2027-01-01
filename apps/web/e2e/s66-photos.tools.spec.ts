import { readFile } from "node:fs/promises";
import { checkScreen } from "@bill-check/core";
import { paperWords } from "@bill-check/core/papers";

import { readBack } from "../lib/papers/read-back";
import { photoKeys } from "../lib/test-tools/photo-bills";
import {
  atFirstLook,
  billFile,
  force,
  openCheck,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import type { Forced } from "../lib/test-tools/forced";
import { button, expect, heading, test } from "./support";

// F6: the four papers from a photo bill, with AI help and without it. The PDF bills are in s66-papers.

const { choose, papers, names } = paperWords;
const ways: Record<string, Forced> = {
  "AI helps": {},
  "AI is blocked": { say: "DAILY_LIMIT" },
};

for (const [kind, bill] of Object.entries({
  "a good": "bill-013",
  "a poor": "bill-053",
}))
  for (const [way, forced] of Object.entries(ways))
    test(`S66.1 S75.1 the papers of ${kind} photo bill, when ${way}`, async ({
      page,
      watch,
      baseURL,
    }) => {
      test.setTimeout(90_000);
      const key = photoKeys("60").find((one) => one.bill === bill)!;
      const photos = key.files.map(billFile);
      await force(page, { readings: readingsOf(photos), ...forced });
      await readBill(page, photos);
      await atFirstLook(page, 40_000);
      await openCheck(page);
      // What was sent to read the bill. Nothing more may be sent from here on.
      takeSent(watch, baseURL!);

      await button(page, choose.open).click();
      const willAsk = page.getByRole("button", { name: checkScreen.willAsk });
      await expect(heading(page)).toHaveText(choose.heading);
      const marked = (await willAsk.count()) > 0;
      if (marked) await willAsk.first().click();
      await button(page, choose.done).click();
      await expect(heading(page)).toHaveText(papers.heading);

      for (const name of Object.values(names)) {
        const download = button(page, `${papers.download} ${name}`);
        // A query letter needs a point that was chosen (S69.2).
        if (name === names.query && !marked) continue;
        const [file] = await Promise.all([
          page.waitForEvent("download"),
          download.click(),
        ]);
        const made = await readBack(
          new Uint8Array(await readFile(await file.path())),
        );
        expect(made.join("").length, name).toBeGreaterThan(200);
        if (name === names.summary) expect(made.length).toBe(1);
      }
      expect(watch.sent).toEqual([]);
    });
