import {
  markKeys,
  newBill,
  runChecks,
  type BillRecord,
  type PaperInput,
} from "@bill-check/core";
import { savingWords } from "@bill-check/core/saving-words";
import { paperWords } from "@bill-check/core/papers";
import { mostFindings, mostLines } from "@bill-check/core/record-types";
import { items } from "@bill-check/core/items";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { opening, type State } from "@/lib/check/check";
import { answers } from "@/lib/test-tools/bills";
import { billOfKey } from "@/lib/test-tools/check-bills";
import { DeleteCopy } from "./delete-copy";
import { Finished } from "./finished";
import { Leaving } from "./leaving";
import { SaveCopy } from "./save-copy";

// F7: what stands on the new screens before anything is tapped. The taps are tested in the browser.

const state: State = opening;
vi.mock("./use-check", () => ({ check: {}, useCheck: () => state }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({}),
  usePathname: () => "/",
}));
afterEach(() => vi.unstubAllEnvs());

const checkBill = billOfKey(
  answers("60").find(
    (one) => one.kind === "pdf" && runChecks(billOfKey(one)).findings.length,
  )!,
);
const { findings } = runChecks(checkBill);
const input = {
  result: { findings, checkBill },
  marks: {},
} as unknown as PaperInput;

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, "|")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');
const show = (node: React.ReactNode) => renderToStaticMarkup(node);

const reading = (copy?: BillRecord["copy"]) => ({
  bill: { ...newBill("r"), copy },
  pages: [],
  now: null,
  carriedOn: null,
});
const code = "0123456789ABCDEFGHJKMNPQRS";

describe("before you go", () => {
  const leaving = (bill: BillRecord = newBill("r")) =>
    show(<Leaving input={input} bill={bill} />);

  test("S76.1 S76.2 where a copy can be saved, it asks and chooses nothing", () => {
    vi.stubEnv("SAVING", "on");
    const html = leaving();
    const words = savingWords.leaving;
    for (const sentence of [
      words.optional,
      words.rate,
      words.usefulness,
      words.recommend,
      words.plan,
      words.next,
    ])
      expect(text(html)).toContain(sentence);
    expect(html).not.toContain('aria-pressed="true"');
    expect(text(html)).not.toContain(paperWords.leaving.finish);
  });

  test("S76.3 what was answered is shown again", () => {
    vi.stubEnv("SAVING", "on");
    const ratings = Object.fromEntries(
      markKeys(findings[0]!).map((key) => [key, "wrong" as const]),
    );
    const html = leaving({
      ...newBill("r"),
      ratings,
      usefulness: 3,
      recommend: 10,
      plan: "itemised",
    });
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(3);
    expect(html).toContain('value="itemised" selected');
  });

  test("S76.4 with no point there is nothing to rate", () => {
    vi.stubEnv("SAVING", "on");
    const none = { result: { findings: [], checkBill }, marks: {} };
    const html = show(
      <Leaving input={none as unknown as PaperInput} bill={newBill("r")} />,
    );
    expect(text(html)).not.toContain(savingWords.leaving.rate);
    expect(text(html)).toContain(savingWords.leaving.usefulness);
  });

  test("S80.1 a bill too large for a record is not asked about", () => {
    vi.stubEnv("SAVING", "on");
    const many = <T,>(length: number, one: T) =>
      Array.from({ length }, () => one);
    for (const result of [
      {
        findings,
        checkBill: {
          ...checkBill,
          lines: many(mostLines + 1, checkBill.lines[0]),
        },
      },
      { findings: many(mostFindings + 1, findings[0]), checkBill },
    ]) {
      const large = { result, marks: {} } as unknown as PaperInput;
      const html = text(show(<Leaving input={large} bill={newBill("r")} />));
      expect(html).toContain(paperWords.leaving.finish);
      expect(html).not.toContain(savingWords.leaving.optional);
    }
  });

  test("S85.3 where nothing can be saved, it is as F6 left it", () => {
    const html = text(leaving());
    expect(html).toContain(paperWords.leaving.finish);
    expect(html).not.toContain(savingWords.leaving.optional);
  });
});

describe("save a copy", () => {
  const save = (copy?: BillRecord["copy"]) =>
    text(show(<SaveCopy reading={reading(copy)} items={items} />));

  test("S77.2 what is kept and what never is, and the box is not ticked", () => {
    const html = show(<SaveCopy reading={reading()} items={items} />);
    const words = savingWords.save;
    for (const sentence of [words.kept, words.never, words.until, words.agree])
      expect(text(html)).toContain(sentence);
    expect(html).toContain('aria-checked="false"');
    expect(text(html)).not.toContain(words.tick);
  });

  // F7 Q1: the founder chose the mockup's screen, on 1 January 2027.
  test("S77.7 a save with no answer shows the mockup's screen, with no code", () => {
    const html = save({ code, state: "sent" });
    expect(html).toContain(savingWords.failed.heading);
    expect(html).toContain(savingWords.failed.text);
    expect(html).not.toContain("0123-4567");
    expect(text(html)).not.toContain("could not tell");
  });

  test("S78.1 S78.5 a saved copy: the code, and no question", () => {
    const html = save({ code, state: "saved" });
    expect(html).toContain(savingWords.code.heading);
    expect(html).toContain("0123-4567-89AB-CDEF-GHJK-MNPQ-RS");
    expect(html).not.toContain(savingWords.save.agree);
  });
});

test("S83.2 'Finished' says what became of the copy", () => {
  const said = (copy?: "saved") =>
    text(show(<Finished afterDeath={false} copy={copy} />));
  expect(said()).toContain(paperWords.finished.noCopy);
  expect(said("saved")).toContain(savingWords.finished.saved);
  expect(said("saved")).not.toContain(paperWords.finished.noCopy);
});

test("S81.1 the delete screen asks for the code", () => {
  const html = text(show(<DeleteCopy />));
  expect(html).toContain(savingWords.delete.text);
  expect(html).toContain(savingWords.delete.label);
});
