import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import {
  checkScreen,
  newBill,
  newPage,
  points,
  rulesFile,
  runChecks,
  say,
  secondLook,
  sayCheck,
  toCheckBill,
  whoToAsk,
  wording,
  type BillRecord,
  type PageRecord,
  type ReadPage,
  type ReadRow,
  markKeys,
  paperLinks,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { opening, type State } from "@/lib/check/check";
import { CorrectLine } from "./correct-line";
import { FindingScreen } from "./finding";
import { notCheckedItems } from "./not-checked-list";
import { CheckScreens } from "./screens";

let state: State = opening;
// Loaded later in the app (F6 S75.2). Here they are there at once.
vi.mock("./later", () => import("./later-screens"));
vi.mock("./use-check", () => ({ check: {}, useCheck: () => state }));

const row = (serial: number, more: Partial<ReadRow> = {}): ReadRow => ({
  section: "Pharmacy",
  serial,
  text: `Item ${serial}`,
  from: "2026-03-02",
  to: null,
  qty: "2",
  unit: null,
  rate: "5.00",
  mrp: null,
  amount: "10.00",
  discount: null,
  tax: null,
  top: 10 + serial,
  bottom: 11 + serial,
  ...more,
});

const pdfPage = (
  rows: ReadRow[],
  more: Partial<ReadPage> = {},
): PageRecord => ({
  ...newPage(1, 1, "pdf"),
  results: { P1: { ok: true, why: null } },
  pdf: {
    why: null,
    noMoney: false,
    carry: {} as never,
    page: {
      isBill: true,
      printedPage: null,
      printedPages: null,
      header: null,
      billNumber: null,
      pdfCheck: "passed",
      rows,
      subtotals: [],
      discountPercent: null,
      totals: {},
      receipts: [],
      unread: [],
      ...more,
    },
  },
});

/** Each of these rows charges more than its quantity and rate. */
const wrong = (n: number) =>
  Array.from({ length: n }, (_, i) => row(i + 1, { amount: `${20 + i}.00` }));

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, "|")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replace(/\|+/g, "|");

const show = (
  page: PageRecord | PageRecord[],
  record: Partial<BillRecord> = {},
) => {
  state = {
    ...opening,
    screen: "first_look",
    items,
    reading: {
      pages: [page].flat(),
      now: null,
      carriedOn: null,
      bill: { ...newBill("r"), ...record },
    },
  };
  return text(renderToStaticMarkup(<CheckScreens />));
};

const checked = (page: PageRecord) => {
  const bill = toCheckBill(newBill("r"), [page], items)!;
  return { bill, ...runChecks(bill) };
};

describe("S42 see the bill check", () => {
  test("S42.1 a PDF bill shows the points, the amount in question, the top 3 and the others", () => {
    const shown = show(pdfPage(wrong(4), { totals: { gross: "86.00" } }));
    expect(shown).toContain(sayCheck.points(4));
    // 10 + 11 + 12 + 13 rupees more than quantity times rate.
    expect(shown).toContain(`${checkScreen.totalAtStake}|₹46.00`);
    expect(shown).toContain(sayCheck.top(3));
    // The largest amount first.
    expect(shown.indexOf("Item 4")).toBeLessThan(shown.indexOf("Item 3"));
    expect(shown.indexOf(checkScreen.others)).toBeLessThan(
      shown.indexOf("Item 1"),
    );
    expect(shown).not.toContain(wording.firstLook.pdf);
  });

  test("S42.2 with no point it says what was checked, and never that the bill is correct", () => {
    const shown = show(pdfPage([row(1)], { totals: { gross: "10.00" } }));
    expect(shown).toContain(checkScreen.none);
    expect(shown).toContain(checkScreen.notConfirm);
    expect(shown).not.toContain(checkScreen.totalAtStake);
    const part = show(
      pdfPage([row(1)], { unread: [{ afterRow: 1, reason: "blurred" }] }),
    );
    expect(part).toContain(checkScreen.nonePart);
  });

  test("S42.3 a point has the row, what we saw, why, what to ask, the amount, the paper and who to ask", () => {
    const { bill, findings } = checked(
      pdfPage(wrong(1), { totals: { gross: "20.00" } }),
    );
    const shown = text(
      renderToStaticMarkup(
        <FindingScreen
          finding={findings[0]!}
          bill={bill}
          version={rulesFile.version}
          mark={undefined}
          onBack={() => {}}
          onCorrect={() => {}}
        />,
      ),
    );
    for (const part of [
      "Page 1, row 1",
      "Item 1",
      "2 × ₹5.00",
      "Page 1, row 1: 2 × ₹5.00 comes to ₹10.00, but the bill appears to charge ₹20.00.",
      checkScreen.classes.likely_error,
      points.quantityRate.why,
      points.quantityRate.ask,
      `${checkScreen.atStake}|₹10.00`,
      "Itemised bill",
      whoToAsk.hospital,
      checkScreen.willAsk,
      checkScreen.notPursuing,
      checkScreen.correct,
      sayCheck.version("CAL-01", rulesFile.version),
      checkScreen.backToPoints,
    ])
      expect(shown).toContain(part);
  });

  test("S42.4 what could not be checked is listed with a plain reason for each", () => {
    const page = pdfPage([row(1)]);
    const shown = show(page);
    const { notRun } = checked(page);
    expect(notRun.length).toBeGreaterThan(0);
    for (const { checkId, reason } of notRun) {
      expect(shown).toContain(checkScreen.checkNames[checkId]);
      expect(shown).toContain(checkScreen.reasons[reason]);
    }
  });

  test("S42.5 a mark stays on its point after the checks run again", () => {
    const page = pdfPage(wrong(1), { totals: { gross: "20.00" } });
    const [finding] = checked(page).findings;
    const shown = show(page, { marks: { [finding!.key]: "ask" } });
    expect(shown).toContain(checkScreen.willAsk);
  });

  test("S42.7 every line, the money, the correction and more pages stay", () => {
    const shown = show(pdfPage([row(1)]));
    for (const part of [
      wording.firstLook.money.heading,
      checkScreen.seeLines,
      wording.firstLook.change,
      checkScreen.addPages,
    ])
      expect(shown).toContain(part);
  });

  test("S42.7 a page that was not read is named, with a way to read it", () => {
    const failed: PageRecord = {
      ...newPage(2, 2, "photo"),
      results: { O1: { ok: false, why: "too_doubtful" } },
      leftOut: "stopped",
    };
    const shown = show([pdfPage([row(1)]), failed]);
    for (const part of [
      wording.firstLook.notChecked.heading,
      wording.firstLook.notChecked.rest,
    ])
      expect(shown).toContain(part);
    const lost = show([pdfPage([row(1)]), { ...failed, leftOut: "family" }]);
    expect(lost).toContain(say.clearerPhoto(2));
  });

  test("S42.3 the row of a point shows its date and its MRP", () => {
    expect(checkScreen.lineDates("1 March", "3 March")).toBe(
      "1 March to 3 March",
    );
    expect(checkScreen.lineDates("1 March", "1 March")).toBe("1 March");
    expect(checkScreen.lineMrp("₹5.00")).toBe("MRP ₹5.00");
  });

  test("S51.12 a PDF page whose text could not be read stops every check, and is not called a photo", () => {
    const unread = {
      ...pdfPage(wrong(2)),
      handledAs: "photo" as const,
      results: { P1: { ok: false, why: "no_columns" as const } },
    };
    const photo = {
      ...pdfPage(wrong(3)),
      handledAs: "photo" as const,
      results: {},
    };
    for (const pages of [
      [pdfPage(wrong(1)), unread],
      [pdfPage(wrong(1)), unread, photo],
      [photo, unread],
    ]) {
      const shown = show(pages);
      expect(shown).toContain(
        say.pdfNotChecked(pages.indexOf(unread as never) + 1),
      );
      for (const absent of [
        wording.firstLook.photos,
        checkScreen.why,
        secondLook.possible,
        secondLook.open,
        "you may want to ask about",
      ])
        expect(shown).not.toContain(absent);
    }
  });

  test("S53.1 S53.2 a bill of PDF text goes straight to its points", () => {
    const shown = show(pdfPage(wrong(1), { totals: { gross: "20.00" } }));
    expect(shown).toContain(sayCheck.points(1));
    expect(shown).not.toContain(secondLook.open);
    expect(shown).not.toContain(secondLook.fromPhotos);
  });
});

test("S41.3 the card of a grouped point says which other rows it covers", () => {
  const name = { text: "Item" };
  const shown = show(
    pdfPage([
      row(1, { ...name, amount: "20.00" }),
      row(2, { ...name, amount: "20.00" }),
      row(3, { ...name, amount: "20.00" }),
    ]),
  );
  expect(shown).toContain(sayCheck.same(2, "Page 1, row 2; Page 1, row 3"));
});

test("S41.3 a repeat of three rows names only the third as another", () => {
  const same = { text: "Item" };
  const shown = show(pdfPage([row(1, same), row(2, same), row(3, same)]));
  expect(shown).toContain(sayCheck.same(1, "Page 1, row 3"));
});

test("S70.2 a bill that no check can run on still offers the request letter", () => {
  const unread = {
    ...pdfPage(wrong(2)),
    handledAs: "photo" as const,
    results: { P1: { ok: false, why: "no_columns" as const } },
  };
  expect(show([pdfPage(wrong(1)), unread])).toContain(paperLinks.request);
  expect(show(pdfPage(wrong(1)))).not.toContain(paperLinks.request);
});

test("S42.1 Q22 no amount in question is shown where the points are about totals only", () => {
  const shown = show(
    pdfPage([row(1)], { totals: { gross: "10.00", net: "510.00" } }),
  );
  expect(shown).toContain(sayCheck.points(1));
  expect(shown).not.toContain(checkScreen.totalAtStake);
});

describe("S44 correct a line", () => {
  test("S44.1 the four boxes hold what was read", () => {
    const html = renderToStaticMarkup(
      <CorrectLine
        line={{
          page: 1,
          place: 1,
          serial: 14,
          section: null,
          category: "medicines",
          itemId: null,
          text: "Item",
          qtyMilli: 2000,
          unit: null,
          ratePaise: 500,
          amountPaise: 2000,
          notClear: [],
        }}
        page={pdfPage([])}
        checkable
        onDone={() => {}}
      />,
    );
    expect(text(html)).toContain(sayCheck.correctRow(14));
    expect(text(html)).toContain(checkScreen.correctText);
    expect([...html.matchAll(/value="([^"]*)"/g)].map((m) => m[1])).toEqual([
      "Item",
      "2",
      "5.00",
      "20.00",
    ]);
  });
  test("S44.1 promises no check for a bill that is not checked", () => {
    const html = renderToStaticMarkup(
      <CorrectLine
        line={{
          page: 1,
          place: 1,
          serial: 14,
          section: null,
          category: "medicines",
          itemId: null,
          text: "Item",
          qtyMilli: 2000,
          unit: null,
          ratePaise: 500,
          amountPaise: 2000,
          notClear: [],
        }}
        page={pdfPage([])}
        checkable={false}
        onDone={() => {}}
      />,
    );
    expect(text(html)).toContain(checkScreen.correctOnly);
    expect(text(html)).not.toContain(checkScreen.correctText);
    expect(text(html)).not.toContain(checkScreen.save);
  });
});

describe("found by the Stage 6 review", () => {
  test("S42.2 a bill with a page twice says only part could be checked", () => {
    const sheet = pdfPage([row(1)]);
    state = {
      ...opening,
      screen: "first_look",
      items,
      reading: {
        pages: [sheet, { ...sheet, at: 2 }],
        now: null,
        carriedOn: null,
        bill: newBill("r"),
      },
    };
    expect(text(renderToStaticMarkup(<CheckScreens />))).toContain(
      checkScreen.nonePart,
    );
  });

  test("S42.4 a check is not shown to have skipped the rows of another", () => {
    const { bill } = checked(pdfPage([row(1), row(2)]));
    const found = notCheckedItems(
      [
        {
          checkId: "RX-01",
          reason: "figure_not_read",
          pages: [],
          lineIds: ["1.1"],
        },
        {
          checkId: "CAL-01",
          reason: "figure_not_read",
          pages: [],
          lineIds: ["1.2"],
        },
      ],
      bill,
    );
    expect(found.map(({ checks, detail }) => [checks, detail])).toEqual([
      [checkScreen.checkNames["RX-01"], sayCheck.where("Page 1, row 1")],
      [checkScreen.checkNames["CAL-01"], sayCheck.where("Page 1, row 2")],
    ]);
  });

  test("S42.5 a mark stays when the name of its line is set right", () => {
    const page = pdfPage(wrong(1), { totals: { gross: "20.00" } });
    const [finding] = checked(page).findings;
    const shown = show(page, {
      marks: Object.fromEntries(markKeys(finding!).map((key) => [key, "ask"])),
      edits: [
        {
          file: 1,
          at: 1,
          line: 1,
          was: {
            source: "pdf",
            text: "Item 1",
            qtyMilli: 2000,
            ratePaise: 500,
            amountPaise: 2000,
          },
          text: "Another name",
          qtyMilli: 2000,
          ratePaise: 500,
          amountPaise: 2000,
        },
      ],
    });
    expect(shown).toContain("Another name");
    expect(shown).toContain(checkScreen.willAsk);
  });

  test("S44 a corrected line says so on the point", () => {
    const { bill, findings } = checked(
      pdfPage(wrong(1), { totals: { gross: "20.00" } }),
    );
    const html = renderToStaticMarkup(
      <FindingScreen
        finding={findings[0]!}
        bill={{
          ...bill,
          lines: bill.lines.map((line) => ({ ...line, corrected: true })),
        }}
        version={rulesFile.version}
        mark={undefined}
        onBack={() => {}}
        onCorrect={() => {}}
      />,
    );
    expect(html).toContain(checkScreen.correctedByYou);
  });
});

test("S44.4 changing the dates runs the checks again", () => {
  const page = pdfPage([row(1, { from: "2026-03-09" })], {
    totals: { gross: "10.00" },
  });
  const dated = (discharged: string) =>
    runChecks(
      toCheckBill(
        {
          ...newBill("r"),
          corrected: { admitted: "2026-03-01", discharged },
        },
        [page],
        items,
      )!,
    ).findings.map(({ checkId }) => checkId);
  expect(dated("2026-03-05")).toContain("LOS-03");
  expect(dated("2026-03-10")).not.toContain("LOS-03");
});

test("S45.1 the screens of the bill check hold no sentence of their own", () => {
  for (const name of [
    "bill-check",
    "finding",
    "correct-line",
    "not-checked-list",
    "lines",
  ]) {
    const code = readFileSync(
      new URL(`./${name}.tsx`, import.meta.url),
      "utf8",
    ).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    // Words between tags, or a quoted text of several words that starts like a sentence.
    expect(code, name).not.toMatch(
      />\s*[A-Z][a-z]+(?: [a-z]+)+[^<{]*<|"[A-Z][a-z]+(?: [a-z]+){2,}[^"]*"/,
    );
  }
});
