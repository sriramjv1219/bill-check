import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import {
  checkScreen,
  judge,
  newBill,
  sayCheck,
  saySecondLook,
  sayUnconfirmed,
  secondLook,
  settings,
  toBill,
  wording,
  type Bill,
  type BillRecord,
  type LookRecord,
  type PageRecord,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { opening, type State } from "@/lib/check/check";
import type { ReadingView } from "@/lib/check/reading";
import { photoKeys, photosOf } from "@/lib/test-tools/photo-bills";
import { photoRecord } from "@/lib/test-tools/settled-photos";
import { Lines } from "./lines";
import { Money } from "./money";
import { Overview } from "./overview";
import { CheckScreens } from "./screens";

// What a family sees of a photo bill: the first look, the bill check, and what could not be confirmed. The bills are
// made-up photos as the real readers of the phone saw them.

let state: State = opening;
// Loaded later in the app (F6 S75.2). Here they are there at once.
vi.mock("./later", () => import("./later-screens"));
vi.mock("./use-check", () => ({ check: {}, useCheck: () => state }));

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, "|")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replace(/\|+/g, "|");

/** The pages of a made-up photo bill, as they are after the phone has read them. */
const pagesOf = (bill: string, set: "60" | "more" = "60") => {
  const key = photoKeys(set).find((one) => one.bill === bill)!;
  return photosOf(key, set).map(({ reading }, i) =>
    photoRecord(i + 1, reading),
  );
};
/** A good photo bill with four points, and one with more that could not be confirmed. */
const some = () => pagesOf("bill-013");
/** A bill with possible points, of which none holds. */
const none = () => pagesOf("bill-025");

function show(
  pages: PageRecord[],
  bill: Partial<BillRecord> = {},
  now: ReadingView["now"] = null,
  busy = !!now,
) {
  state = {
    ...opening,
    screen: "first_look",
    items,
    busy,
    reading: {
      pages,
      now,
      carriedOn: null,
      bill: { ...newBill("r"), ...bill },
    },
  };
  return plain(renderToStaticMarkup(<CheckScreens />));
}
const judged = (pages: PageRecord[]) => judge(newBill("r"), pages, items)!;
/** Every page has had its first look, and the bill has no look left. */
const asked = (pages: PageRecord[]) =>
  pages.map((page) => ({ ...page, asked: true }));
const left = { firstLookLeft: true };
const off = {
  noHelp: { code: "BUSY", from: null, all: true },
} as Partial<BillRecord>;
const look = (state: LookRecord["state"]): LookRecord =>
  ({
    page: 1,
    look: "check",
    want: "rows",
    ids: ["1.1"],
    state,
  }) as unknown as LookRecord;
const reading = {
  stage: "looks",
  done: 2,
  all: 7,
  page: 1,
} as unknown as ReadingView["now"];

describe("S53 follow the first look", () => {
  test("S53.1 S53.3 while rows are read again: how far it is, three possible points, and no way on", () => {
    const shown = show(some(), {}, reading);
    const { possible } = judged(some());
    expect(possible.length).toBeGreaterThan(settings.firstLookPoints);
    for (const part of [
      wording.firstLook.heading,
      `${secondLook.reading}|2 of 7 done. ${secondLook.mayChange}`,
      secondLook.possible,
      secondLook.still,
    ])
      expect(shown).toContain(part);
    // F5 Q10: answered by the founder on 30 December 2026.
    expect(shown.split(`|${secondLook.tag}|`)).toHaveLength(
      settings.firstLookPoints + 1,
    );
    for (const absent of [
      secondLook.open,
      wording.firstLook.change,
      checkScreen.why,
      sayCheck.points(4),
    ])
      expect(shown).not.toContain(absent);
  });

  test("S53.1 a bill without a possible point says so while rows are read again", () => {
    expect(show(pagesOf("bill-004"), {}, reading)).toContain(
      `${secondLook.possible}|${secondLook.noPossible}`,
    );
  });

  test("S53.3 the progress is told to screen readers, in a box that stays", () => {
    const box = /<section role="status"/;
    show(some(), {}, reading);
    expect(renderToStaticMarkup(<CheckScreens />)).toMatch(box);
    show(asked(some()));
    expect(renderToStaticMarkup(<CheckScreens />)).toMatch(box);
  });

  test("S53.3 rows that wait for their turn are never called finished", () => {
    // The first look is on the screen a moment before the first question goes out, and again after a reload.
    const pages = some().map((page) => ({ ...page, reserved: true }));
    const shown = show(
      pages,
      { extraLooks: 10, pagesReserved: pages.length },
      null,
      true,
    );
    expect(shown).toContain(secondLook.reading);
    expect(shown).toMatch(/\|0 of \d+ done\./);
    expect(shown).not.toContain(secondLook.open);
  });

  test("S53.1 S53.2 no row needed another look: it opens finished, with the button to go on", () => {
    const shown = show(pagesOf("sideways-photo", "more"));
    for (const part of [
      wording.firstLook.heading,
      `${secondLook.ready}|${secondLook.notNeeded}`,
      secondLook.open,
    ])
      expect(shown).toContain(part);
    expect(shown).not.toContain(secondLook.possible);
    expect(shown).not.toContain(secondLook.tag);
  });

  test("S53.2 AI help was not available: the first look stays one, and says that a part is missing", () => {
    const shown = show(some(), off);
    for (const part of [
      wording.firstLook.heading,
      `${secondLook.ready}|${secondLook.part}`,
      wording.firstLook.notChecked.heading,
      wording.firstLook.notChecked.busy,
      wording.firstLook.notChecked.again,
      secondLook.open,
    ])
      expect(shown).toContain(part);
    expect(shown).not.toContain(secondLook.finished);
  });

  test("S53.7 a look that failed: the approved box, Try again, and whether points are left", () => {
    const failed = { looks: [look("failed")], extraLooks: 9, looksUsed: 1 };
    const points = show(asked(some()), failed);
    const { heading, text, points: withPoints, noPoints } = secondLook.failed;
    expect(points).toContain(`${heading}|${text} ${withPoints}`);
    expect(points).toContain(checkScreen.tryAgain);
    const without = show(asked(none()), failed);
    expect(without).toContain(`${heading}|${text} ${noPoints}`);
  });

  test("S53.7 without a look left, nothing offers to try again", () => {
    const shown = show(asked(some()), {
      looks: [look("failed")],
      extraLooks: 1,
      looksUsed: 1,
    });
    expect(shown).toContain(secondLook.failed.heading);
    expect(shown).not.toContain(checkScreen.tryAgain);
  });

  test("S53.2 S53.7 rows that are left because the bill has no look left: the same box", () => {
    const pages = asked(some());
    const bill = { extraLooks: 1, looksUsed: 1 };
    for (const shown of [show(pages, bill), show(pages, { ...bill, ...left })])
      expect(shown).toContain(secondLook.failed.heading);
    expect(show(pages, bill)).toContain(secondLook.part);
  });

  test("S53.2 after the second look, it says that the rows were read again", () => {
    const shown = show(pagesOf("sideways-photo", "more"), {
      looks: [look("read")],
    });
    expect(shown).toContain(`${secondLook.ready}|${secondLook.again}`);
  });

  test("S53.5 S53.6 the bill check is shown once the family went on, and the first look again when it is read anew", () => {
    expect(show(some(), left)).toContain(sayCheck.points(4));
    expect(show(some(), { firstLookLeft: false })).not.toContain(
      sayCheck.points(4),
    );
    // A correction can make a row doubtful. Nothing is read then, so the bill check stays.
    const ready = some().map((page) => ({ ...page, reserved: true }));
    expect(show(ready, { ...left, extraLooks: 9 })).toContain(
      sayCheck.points(4),
    );
  });
});

describe("S52 see what could not be confirmed", () => {
  test("S52.1 S52.2 each possible point that is kept out is listed once, with its place and no amount", () => {
    const shown = show(some(), left);
    const { unconfirmed } = judged(some());
    expect(unconfirmed.length).toBeGreaterThan(1);
    const sentences = new Set(unconfirmed.map(sayUnconfirmed));
    expect(shown).toContain(saySecondLook.notConfirmed(sentences.size));
    const list = shown.slice(shown.indexOf(secondLook.leftOut));
    const part = list.slice(0, list.indexOf(wording.firstLook.money.heading));
    for (const sentence of sentences) {
      expect(part.split(sentence)).toHaveLength(2);
      expect(sentence).toMatch(/page \d/);
    }
    expect(part).not.toContain("₹");
  });

  test("S50.7 each check that could not finish because AI failed is named, with its page and row", () => {
    const pages = asked(some());
    const failed = { ...left, looks: [look("failed")] };
    const shown = show(pages, failed);
    for (const one of judge({ ...newBill("r"), ...failed }, pages, items)!
      .unconfirmed) {
      expect(shown).toContain(checkScreen.checkNames[one.checkId]);
      expect(shown).toContain(sayUnconfirmed(one));
    }
  });

  test("S52.2 a bill of which everything was confirmed has no such list", () => {
    expect(show(pagesOf("bill-020"), left)).not.toContain("could not confirm");
  });

  test("S52.4 the heading without a point: not finished, a part, or all of the checks", () => {
    const failed = show(asked(none()), { ...left, looks: [look("failed")] });
    expect(failed).toContain(secondLook.notFinished);
    expect(failed).toContain(secondLook.failed.noPoints);
    expect(failed).not.toContain(checkScreen.notConfirm);
    // Doubtful rows that nobody could look at again.
    expect(show(none(), { ...left, ...off })).toContain(checkScreen.nonePart);
  });

  test("S52.5 above the points it says that they come from photos, and so are worth asking", () => {
    const shown = show(some(), left);
    expect(shown).toContain(secondLook.fromPhotos);
    expect(shown).not.toContain(checkScreen.classes.likely_error);
  });

  test("S52.3 S50.2 no message asks the family to check a figure", () => {
    const failed = { looks: [look("failed")] };
    for (const pages of [some(), none()])
      for (const bill of [{}, off, left, failed, { ...left, ...failed }])
        for (const now of [null, reading])
          expect(show(pages, bill, now)).not.toMatch(
            /please check|check (this|the) (figure|amount|row|line)|is this (right|correct)|confirm (this|the) /i,
          );
  });
});

describe("S48.3 what a sum changed is said beside what we read", () => {
  const changed = (): Bill => {
    const bill = structuredClone(toBill(newBill("r"), some(), items)!);
    const line = bill.pages[0]!.lines[0]!;
    line.amountPaise = 12_000;
    line.readAs = { amount: 72_000 };
    bill.pages[0]!.lines[1]!.readAs = { qty: null } as never;
    bill.pages[0]!.readTwice = [1];
    const total = { value: 50_000, clear: false, readAs: 90_000 };
    bill.total = total;
    bill.totals.gross = total;
    return bill;
  };

  test("S48.3 on a line, and where a row was taken out", () => {
    const shown = plain(
      renderToStaticMarkup(<Lines pages={changed().pages} />),
    );
    expect(shown).toContain(
      "Amount worked out from the total. We read ₹720.00.",
    );
    expect(shown).toContain(
      "Quantity worked out from the total. We could not read it.",
    );
    expect(shown).toContain(secondLook.readTwice);
    // A quantity is no money.
    const bill = changed();
    bill.pages[0]!.lines[1]!.readAs = { qty: 7_500 };
    expect(plain(renderToStaticMarkup(<Lines pages={bill.pages} />))).toContain(
      "Quantity worked out from the total. We read 7.5.",
    );
  });

  test("S48.3 on a total, wherever it is shown", () => {
    const note = "Worked out from the other figures. We read ₹900.00.";
    const bill = changed();
    for (const part of [
      <Money key="money" bill={bill} />,
      <Overview key="overview" bill={bill} still />,
    ])
      expect(plain(renderToStaticMarkup(part))).toContain(note);
    expect(
      plain(
        renderToStaticMarkup(
          <Money bill={toBill(newBill("r"), some(), items)!} />,
        ),
      ),
    ).not.toContain("Worked out");
  });
});

test("S45.1 S52.3 the first look holds no sentence of its own", () => {
  const code = readFileSync(
    new URL("./second-look.tsx", import.meta.url),
    "utf8",
  ).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  expect(code).not.toMatch(
    />\s*[A-Z][a-z]+(?: [a-z]+)+[^<{]*<|"[A-Z][a-z]+(?: [a-z]+){2,}[^"]*"/,
  );
});
