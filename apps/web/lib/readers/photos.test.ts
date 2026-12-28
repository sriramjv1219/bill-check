import {
  firstPage,
  readPhotoPage,
  shown,
  shownName,
  type LineField,
  type PhotoReading,
  type VotedRow,
} from "@bill-check/core";
import { describe, expect, test } from "vitest";
import { answers, type AnswerLine, type Answers } from "@/lib/test-tools/bills";
import {
  loadReadings,
  readersNow,
  type SavedPage,
} from "@/lib/test-tools/readings";

// The rules for photos, on what the real readers saw on all made-up photos.

const { readers, pages } = loadReadings();

type Page = {
  file: string;
  seen: SavedPage;
  reading: PhotoReading;
  carry: PhotoReading["carry"];
  lines: AnswerLine[];
  key: Answers;
};

const read = (keys: Answers[]): Page[] =>
  keys.flatMap((key) => {
    let carry = firstPage;
    return key.files.map((file, i) => {
      const seen = pages.get(file)!;
      const before = carry;
      const reading = readPhotoPage(seen, seen.ink, before);
      ({ carry } = reading);
      const lines = key.lines.filter(({ page }) => page === i + 1);
      return { file, seen, reading, carry: before, lines, key };
    });
  });

const photos = (set: "60" | "more") =>
  answers(set).filter(({ kind }) => kind !== "pdf");
const sixty = read(photos("60"));
const harder = read(photos("more"));
const good = sixty.filter(({ key }) => key.kind === "good-photo");
const poor = sixty.filter(({ key }) => key.kind === "poor-photo");

const middle = (place: { top?: number; bottom?: number }) =>
  (place.top! + place.bottom!) / 2;

/** Each printed line with the row that stands where it is printed. */
const match = ({ lines, reading }: Page) => {
  const free = new Set(reading.rows);
  return lines.map((line): [AnswerLine, VotedRow | null] => {
    const near = [...free].sort(
      (a, b) =>
        Math.abs(middle(a) - middle(line)) - Math.abs(middle(b) - middle(line)),
    )[0];
    // A turned photo has no places in its answers.
    const row =
      line.top === undefined
        ? [...free].find(({ serial }) => serial === line.no)
        : near && Math.abs(middle(near) - middle(line)) < 1.3
          ? near
          : undefined;
    if (row) free.delete(row);
    return [line, row ?? null];
  });
};

const wanted = (line: AnswerLine) => ({
  qty: line.qty * 1000,
  rate: line.rate,
  mrp: line.mrp,
  amount: line.amount,
  from: line.date,
  to: line.end_date,
});
type Wanted = keyof ReturnType<typeof wanted>;

const votesOf = (row: VotedRow, name: LineField) =>
  name === "from" || name === "to"
    ? row.dates[name]
    : name === "text"
      ? row.text
      : (row.numbers[name] ?? []);

const share = (
  of: Page[],
  isRight: (line: AnswerLine, row: VotedRow) => boolean,
) => {
  const all = of.flatMap(match);
  return (
    (100 * all.filter(([line, row]) => row && isRight(line, row)).length) /
    all.length
  );
};

const alone =
  (reader: "paddle" | "tesseract") => (line: AnswerLine, row: VotedRow) =>
    (["qty", "rate", "amount"] as const).every(
      (name) =>
        votesOf(row, name).find((vote) => vote.reader === reader)?.value ===
        wanted(line)[name],
    );

const everythingAgreed = (line: AnswerLine, { clear }: VotedRow) =>
  (["qty", "rate", "amount", "from", "to"] as const).every((name) =>
    clear.includes(name),
  ) &&
  (line.mrp === null || clear.includes("mrp"));

test("S18.5 the saved readings were made with the readers and the tidying that are used now", () => {
  expect(readers, "Make them again with: npm run read-photos").toEqual(
    readersNow(),
  );
  expect([...pages.keys()].sort()).toEqual(
    [...sixty, ...harder].map(({ file }) => file).sort(),
  );
});

describe("S22 photos read by two readers", () => {
  test("S22.2 a page that lies on its side or upside down is turned before it is read", () => {
    const turned = harder.filter(({ file }) => /sideways|upside/.test(file));
    expect(
      Object.fromEntries(
        turned.map(({ file, seen }) => [file, seen.pose.turn]),
      ),
    ).toMatchInlineSnapshot(`
      {
        "sideways-left-photo-page-01.jpg": 270,
        "sideways-photo-page-01.jpg": 90,
        "upside-down-photo-page-01.jpg": 180,
      }
    `);
    for (const page of turned)
      expect(
        share([page], (line, { numbers }) =>
          (["qty", "rate", "amount"] as const).every(
            (name) => shown(numbers[name]) === wanted(line)[name],
          ),
        ),
        page.file,
      ).toBe(100);
    expect(sixty.filter(({ seen }) => seen.pose.turn !== 0)).toEqual([]);
  });

  test("S22.3 every figure keeps what each reader saw, and one reader alone proves nothing", () => {
    for (const { file, seen, carry } of [...sixty.slice(0, 40), ...harder])
      for (const one of ["paddle", "tesseract"] as const) {
        const single = { paddle: null, tesseract: null, [one]: seen[one] };
        const { why, rows, totals } = readPhotoPage(single, seen.ink, carry);
        expect(why, file).toBe("reader_failed");
        expect(rows.flatMap(({ clear }) => clear)).toEqual([]);
        expect(totals.filter(({ clear }) => clear)).toEqual([]);
      }
  });

  // The styles of the page: the 60 bills by how they were photographed, and the harder ones by their name.
  const styles = Map.groupBy([...sixty, ...harder], ({ key }) =>
    key.bill.startsWith("bill-") ? key.kind : key.bill,
  );
  describe("S22.4 no wrong figure is agreed on by both readers", () => {
    test.each([...styles])("%s", (_, of) => {
      const wrong: Record<string, string[]> = {};
      for (const page of of)
        for (const [line, row] of match(page))
          for (const name of row?.clear ?? []) {
            if (name === "text" || !(name in wanted(line))) continue;
            const value = shown<number | string>(votesOf(row!, name));
            if (value !== wanted(line)[name as Wanted])
              (wrong[name] ??= []).push(
                `${page.file} row ${line.no}: ${value}`,
              );
          }
      expect(wrong).toEqual({});
    });

    test("nor a wrong total", () => {
      for (const { file, key, reading } of [...sixty, ...harder]) {
        const { receipts = [], ...totals } = key.totals;
        const printed = [
          ...Object.values(key.subtotals),
          ...Object.values(totals),
          ...receipts.map(({ amount }) => amount),
        ].map((paise) => Math.abs(paise as number));
        for (const { clear, votes } of reading.totals)
          if (clear) expect(printed, file).toContain(Math.abs(shown(votes)!));
      }
    });
  });

  test("S22.5 each reader alone is as good as the design says", () => {
    // The design's figures, for quantity, rate and amount, less 2 points.
    expect(share(good, alone("paddle"))).toBeGreaterThan(99.2 - 2);
    expect(share(good, alone("tesseract"))).toBeGreaterThan(92.7 - 2);
    expect(share(poor, alone("paddle"))).toBeGreaterThan(96.4 - 2);
    expect(share(poor, alone("tesseract"))).toBeGreaterThan(77.2 - 2);
  });

  test("S22.6 the readers agree on every figure of enough lines", () => {
    expect(share(good, everythingAgreed)).toBeGreaterThan(95.7 - 2);
    expect(share(poor, everythingAgreed)).toBeGreaterThan(55.8 - 2);
  });

  test("S22.4 a whole page is not called incomplete, and has no row that is not printed", () => {
    const alarms = [...good, ...poor].filter(
      ({ reading }) => reading.missingRows || reading.why,
    );
    expect(alarms.map(({ file, reading }) => [file, reading.why])).toEqual([]);
    for (const page of good) {
      const rows = match(page).map(([, row]) => row);
      expect(rows, page.file).not.toContain(null);
    }
  });

  test("rows in another language make the page incomplete", () => {
    const hindi = harder.filter(({ key }) => key.unread?.length);
    expect(hindi.length).toBeGreaterThan(0);
    for (const { key, reading, file } of hindi)
      if (key.unread!.some(({ page }) => key.files[page - 1] === file))
        expect(reading.missingRows, file).toBe(true);
  });

  describe("S22.7 a page with a painted-out row never counts as complete", () => {
    // Not the last row of the page: nothing on the page itself says that there was one more.
    const chosen = sixty
      .filter(({ reading }) => reading.rows.length >= 4)
      .slice(0, 100);
    const without = (
      { seen, reading, carry }: Page,
      i: number,
      readers: readonly ("paddle" | "tesseract")[],
      paint: boolean,
    ) => {
      const { rows } = reading;
      const { top, bottom } = rows[i % (rows.length - 1)]!;
      const change = { ...seen };
      for (const reader of readers)
        change[reader] = {
          ...seen[reader],
          words: seen[reader].words.filter((word) => {
            const at = middle(word);
            return at < top - 0.2 || at > bottom + 0.2;
          }),
        };
      const { across, down } = seen.ink;
      const bits = Array.from({ length: down }, (_, y) => {
        const row = seen.ink.bits.slice(y * across, (y + 1) * across);
        const at = (100 * (y + 0.5)) / down;
        return at > top - 0.2 && at < bottom + 0.2 ? "0".repeat(across) : row;
      }).join("");
      const ink = paint ? { across, down, bits } : seen.ink;
      return readPhotoPage(change, ink, carry);
    };

    test("there are 100 of them", () => expect(chosen).toHaveLength(100));

    test("for both readers, on the paper", () => {
      const missed = chosen.filter(
        (page, i) =>
          !without(page, i, ["paddle", "tesseract"], true).missingRows,
      );
      expect(missed.map(({ file }) => file)).toEqual([]);
    });

    test("for both readers, while its ink is still there", () => {
      const missed = chosen.filter(
        (page, i) =>
          !without(page, i, ["paddle", "tesseract"], false).missingRows,
      );
      expect(missed.map(({ file }) => file)).toEqual([]);
    });

    test.each(["paddle", "tesseract"] as const)(
      "only for %s: the row stays, and nothing in it is trusted",
      (reader) => {
        for (const [i, page] of chosen.entries()) {
          const { rows } = without(page, i, [reader], false);
          const before = page.reading.rows;
          const { top, bottom } = before[i % (before.length - 1)]!;
          const row = rows.find((one) => {
            const at = middle(one);
            return at > top - 0.3 && at < bottom + 0.3;
          });
          expect(row?.clear, page.file).toEqual([]);
        }
      },
    );
  });
});

/** In % of the lines. If a change of the rules moves a figure, this shows it. */
test("S18 the accuracy of the photo rules", () => {
  const names = (line: AnswerLine, row: VotedRow) =>
    shownName(row) === line.item;
  const figures = (_: AnswerLine, { clear }: VotedRow) =>
    (["qty", "rate", "amount"] as const).every((name) => clear.includes(name));
  const table = Object.fromEntries(
    Object.entries({ good, poor }).map(([kind, of]) => [
      kind,
      Object.fromEntries(
        Object.entries({
          paddle: alone("paddle"),
          tesseract: alone("tesseract"),
          figuresAgreed: figures,
          everythingAgreed,
          names,
        }).map(([name, isRight]) => [name, share(of, isRight).toFixed(1)]),
      ),
    ]),
  );
  expect(table).toMatchInlineSnapshot(`
    {
      "good": {
        "everythingAgreed": "97.2",
        "figuresAgreed": "98.8",
        "names": "85.6",
        "paddle": "99.6",
        "tesseract": "98.5",
      },
      "poor": {
        "everythingAgreed": "76.8",
        "figuresAgreed": "88.7",
        "names": "83.2",
        "paddle": "99.2",
        "tesseract": "82.3",
      },
    }
  `);
});
