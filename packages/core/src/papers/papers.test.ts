import { describe, expect, test } from "vitest";
import type { CheckId, NotRun } from "../checks/types";
import { say } from "../wording";
import { checkScreen } from "../wording/check";
import { paperWords, sayPapers } from "../wording/papers";
import { secondLook } from "../wording/second-look";
import { restOf, textOf } from "./points";
import { samples } from "./samples";
import {
  accusingWord,
  itemText,
  letterBasis,
  queryText,
  summaryPoints,
  toItemRequest,
  toQueryLetter,
  toReport,
  toSummary,
  willAsk,
  type Paper,
  type PaperInput,
} from "./index";

const words = (paper: Paper) =>
  paper.blocks
    .flatMap((block) => {
      if (block.is === "row")
        return [block.label, block.value, block.note ?? ""];
      if (block.is === "numbered")
        return block.items.flatMap(({ text, after }) => [text, after ?? ""]);
      if (block.is === "list") return block.items;
      if (block.is === "blank") return [block.label];
      return block.is === "rule" ? [] : [block.text];
    })
    .join("\n");

const all = Object.entries(samples) as [string, PaperInput][];
const everyPaper = (input: PaperInput) => [
  toSummary(input),
  toReport(input),
  toQueryLetter(input),
  toItemRequest(input),
];

test("the samples have the cases that their names say", () => {
  const count = (input: PaperInput) => input.result?.findings.length ?? 0;
  expect(count(samples.noFindings)).toBe(0);
  expect(count(samples.oneFinding)).toBe(1);
  expect(count(samples.manyFindings)).toBeGreaterThan(5);
  expect(count(samples.summaryBill)).toBe(0);
  expect(samples.summaryBill.result).not.toBeNull();
});

describe("F6 S68 the summary", () => {
  test("S68.2 has at most five points, 'Will ask' first, and never one marked 'Not pursuing'", () => {
    const input = samples.manyFindings;
    const keys = input.result!.findings.map(({ key }) => key);
    const marks = { [keys[0]!]: "not_pursuing", [keys[6]!]: "ask" } as const;
    const chosen = summaryPoints({ ...input, marks }).map(({ key }) => key);
    expect(chosen).toEqual([keys[6], keys[1], keys[2], keys[3], keys[4]]);
    expect(summaryPoints(samples.allNotPursuing)).toEqual([]);
    expect(words(toSummary(samples.allNotPursuing))).toContain(
      paperWords.summary.none,
    );
  });

  test("S68.1 has the hospital, the stay, three blank lines, and each point with page, row and amount", () => {
    const text = words(toSummary(samples.oneFinding));
    for (const part of [
      "Green Valley Hospital",
      "1 Mar 2026 to 6 Mar 2026",
      paperWords.text.patient,
      paperWords.text.number,
      paperWords.text.bill,
      "Page 1, row 1",
      "Amount: ₹50.00",
      paperWords.summary.closing,
    ])
      expect(text).toContain(part);
  });

  test("S68.4 says that there is nothing to ask about", () => {
    expect(words(toSummary(samples.noFindings))).toContain(
      paperWords.summary.none,
    );
  });

  test("S68.3 Q3 can be made smaller: names shortened, then questions left off and said so", () => {
    const text = words(
      toSummary(samples.longNames, { nameLength: 20, points: 2 }),
    );
    expect(text).toContain("…");
    expect(text).toContain(paperWords.summary.more);
    expect(text.match(/Amount: /g)).toHaveLength(2);
  });
});

describe("F6 S69 and S70 the letters", () => {
  test("S69.1 the query letter holds only 'Will ask' points, with the paper for each, and ends with the closing line", () => {
    const input = samples.manyFindings;
    const [, second] = input.result!.findings;
    const asked = { ...input, marks: { [second!.key]: "ask" as const } };
    const text = queryText(asked);
    expect(willAsk(asked)).toEqual([second]);
    expect(text.match(/^\d\. /gm)).toEqual(["1. "]);
    expect(text).toContain("Paper that would help:");
    expect(text.indexOf(paperWords.text.closing)).toBeGreaterThan(
      text.indexOf("1. "),
    );
  });

  test("S70.1 the request asks for every figure and holds no point", () => {
    const text = itemText(samples.allAsked);
    for (const figure of ["date", "quantity and rate", "MRP and batch number"])
      expect(text).toContain(figure);
    expect(text).not.toContain("Page 1, row");
  });

  test("S69.3 S70.3 what is not known is a blank line", () => {
    const text = itemText(samples.nothingRead);
    expect(text).toContain("Hospital: ____");
    expect(text).toContain("Stay: ____");
    expect(itemText(samples.noHospital)).toContain("Hospital: ____");
  });

  test("B4 S71.2 both letters end with their disclaimer, also in the family's own words", () => {
    expect(
      words(toQueryLetter(samples.oneFinding, "Mine")).split("\n"),
    ).toEqual(["Mine", paperWords.disclaimers.query]);
    expect(words(toItemRequest(samples.oneFinding, "")).split("\n")).toEqual([
      "",
      paperWords.disclaimers.item,
    ]);
  });

  test("S71.4 what a letter was made from changes with the marks and the hospital", () => {
    const input = samples.oneFinding;
    const basis = letterBasis("query", input);
    expect(letterBasis("query", input)).toBe(basis);
    expect(letterBasis("query", { ...input, marks: {} })).not.toBe(basis);
    expect(letterBasis("query", { ...input, hospital: "Other" })).not.toBe(
      basis,
    );
    expect(letterBasis("item", { ...input, marks: {} })).toBe(
      letterBasis("item", input),
    );
  });
});

describe("F6 S67 the report", () => {
  test("B1 S67.1 has seven parts in order, with the limits in the first", () => {
    for (const [, input] of all) {
      const report = toReport(input);
      const text = words(report);
      const at = paperWords.report.parts.map((part) => text.indexOf(part));
      expect(at.every((one, i) => one >= 0 && (!i || one > at[i - 1]!))).toBe(
        true,
      );
      expect(text.indexOf(paperWords.report.limits)).toBeLessThan(at[1]!);
    }
  });

  test("S67.2 holds every point, also 'Not pursuing'", () => {
    const input = samples.allNotPursuing;
    const numbered = toReport(input).blocks.find(({ is }) => is === "numbered");
    expect(numbered).toMatchObject({
      items: { length: input.result!.findings.length },
    });
  });

  test("B1 S67.3 names every page that was not read, with the reason", () => {
    const text = words(toReport(samples.notRead));
    for (const sentence of [
      sayPapers.failed(2),
      sayPapers.partly(3),
      sayPapers.notSent(4),
      sayPapers.stopped(5),
      sayPapers.skipped(6),
      "Page 7 was kept.",
    ])
      expect(text).toContain(sentence);
    expect(words(toReport(samples.totalPageNotRead))).toContain(
      paperWords.report.totalPageNotRead,
    );
  });

  test("B1 S67.3 says when a page seems to be missing", () => {
    expect(words(toReport(samples.missingPage))).toContain(
      paperWords.report.missing,
    );
    expect(words(toReport(samples.oneFinding))).not.toContain(
      paperWords.report.missing,
    );
  });

  test("B6 S67.4 lists what could not be confirmed with no amount", () => {
    const text = words(toReport(samples.unconfirmed));
    const sentence = text
      .split("\n")
      .find((one) => one.startsWith("We could not read the MRP"))!;
    expect(sentence).toContain("page 1, row 2");
    expect(sentence).not.toContain("₹");
  });

  test("S67.5 gives the versions and how the bill was read", () => {
    const text = words(toReport({ ...samples.oneFinding, readBy: "rows" }));
    expect(text).toMatch(/Rules version \d+\. Item list version \d+\./);
    expect(text).toContain(paperWords.report.readBy.rows);
  });
});

test("B6 S73.2 what could not be confirmed is in no letter and not on the summary", () => {
  const input = samples.unconfirmed;
  for (const paper of [
    toSummary(input),
    toQueryLetter(input),
    toItemRequest(input),
  ])
    expect(words(paper)).not.toContain("could not read");
});

test("B9 S73.3 no sentence that the app writes accuses, or suggests holding back payment", () => {
  for (const [name, input] of all)
    for (const paper of everyPaper(input)) {
      expect(accusingWord(words(paper)), name).toBeNull();
      expect(words(paper)).not.toMatch(
        /withh[eo]ld|do not pay|don't pay|stop payment|!/i,
      );
    }
  expect(accusingWord(JSON.stringify(paperWords))).toBeNull();
});

test("S71.3 an accusing word that a family types is found", () => {
  expect(accusingWord("This looks like Fraud to me")).toBe("Fraud");
  expect(accusingWord("We were overcharged")).toBe("overcharged");
  expect(accusingWord("Could you please check this?")).toBeNull();
});

describe("findings of the review of stage 3", () => {
  const result = samples.oneFinding.result!;

  test("B1 S67.2 a grouped point names each row once", () => {
    const [first] = samples.manyFindings.result!.findings;
    const all = samples.manyFindings.result!.findings.slice(0, 3);
    const grouped = {
      ...first!,
      lineIds: all.flatMap(({ lineIds }) => lineIds),
      places: all.flatMap(({ places }) => places),
      cases: all.flatMap(({ cases }) => cases),
    };
    expect(textOf(grouped)).not.toContain("same applies");
    expect(restOf(grouped)).toContain("2 more");
  });

  test("B1 S67.1 says that the check of the photos did not finish", () => {
    const text = words(toReport({ ...samples.noFindings, looks: "failed" }));
    expect(text).toContain(secondLook.notFinished);
    expect(text).not.toContain(checkScreen.none);
    expect(words(toReport({ ...samples.noFindings, looks: "open" }))).toContain(
      checkScreen.nonePart,
    );
  });

  /** The checks that the report lists as run, if these parts of one check were left out. */
  const ranWith = (notRun: Partial<NotRun>[], checkId: CheckId = "CAL-01") =>
    words(
      toReport({
        ...samples.oneFinding,
        result: {
          ...result,
          checkBill: {
            ...result.checkBill,
            subtotals: ["Pharmacy", "Room"].map((section) => ({
              section,
              paise: 100,
              page: 1,
            })),
            lines: [
              { ...result.checkBill.lines[0]!, category: "medicines" },
              {
                ...result.checkBill.lines[1]!,
                section: "Room",
                category: "room",
              },
            ],
          },
          notRun: notRun.map((one) => ({
            checkId,
            reason: "figure_not_read",
            pages: [1],
            lineIds: [],
            ...one,
          })),
        },
      }),
    )
      .split(paperWords.report.notDone)[0]!
      .split(paperWords.report.ran)[1]!
      .split("\n")
      .includes(checkScreen.checkNames[checkId]);

  test("B1 S67.4 only a check that ran on something is listed as run", () => {
    const [first, second] = result.checkBill.lines.map(({ id }) => id);
    expect(ranWith([{ lineIds: [first!] }])).toBe(true);
    expect(ranWith([{ lineIds: [first!, second!] }])).toBe(false);
    // The whole check, also where it names pages.
    expect(ranWith([{}])).toBe(false);
    expect(ranWith([{ section: "Balance" }], "CAL-07")).toBe(true);
    expect(
      ranWith([{ section: "Amount to pay" }, { section: "Balance" }], "CAL-07"),
    ).toBe(false);
    expect(ranWith([{ section: "Room" }], "CAL-02")).toBe(true);
    expect(
      ranWith([{ section: "Room" }, { section: "Pharmacy" }], "CAL-02"),
    ).toBe(false);
    // The medicine row is the only one that this check looks at.
    expect(ranWith([{ lineIds: [first!] }], "RX-01")).toBe(false);
  });

  test("B1 S67.3 names a missing page beside a page that failed", () => {
    const text = words(
      toReport({
        ...samples.missingPage,
        unread: [{ page: 2, why: "failed" }],
      }),
    );
    expect(text).toContain(paperWords.report.missing);
  });

  test("B1 S67.2 every line has its section, and each unread row its place", () => {
    const [page] = result.bill.pages;
    const bill = {
      ...result.bill,
      pages: [
        {
          ...page!,
          unread: [
            { after: 1, reason: "other" as const },
            { after: 2, reason: "language" as const },
          ],
          readTwice: [1],
        },
        { ...page!, number: 2, lines: [], unread: [], hasTotals: true },
      ],
    };
    const text = words(
      toReport({ ...samples.oneFinding, result: { ...result, bill } }),
    );
    for (const part of [
      "Pharmacy",
      say.unreadAfter(1),
      say.regionalAfter(2),
      secondLook.readTwice,
      say.totalsOnly(2),
    ])
      expect(text).toContain(part);
  });

  test("B1 S67.6 a date that is known is not dropped with one that is not", () => {
    const input = { ...samples.oneFinding, discharged: null };
    expect(words(toReport(input))).toContain("1 Mar 2026 to ____");
    expect(words(toSummary(input))).toContain("1 Mar 2026 to ____");
  });

  test("S68.4 the summary never leaves off its last point", () => {
    const text = words(toSummary(samples.manyFindings, { points: 0 }));
    expect(text).not.toContain(paperWords.summary.none);
  });
});

describe("found by the review of the whole branch", () => {
  test("S68.1 points beyond the five are said to be in the full report", () => {
    expect(words(toSummary(samples.manyFindings))).toContain(
      paperWords.summary.more,
    );
  });

  test("F6 Q12 with no point, no next step points to questions", () => {
    const report = words(toReport(samples.noFindings));
    for (const next of Object.values(paperWords.papers.next))
      expect(report).not.toContain(next);
  });
});
