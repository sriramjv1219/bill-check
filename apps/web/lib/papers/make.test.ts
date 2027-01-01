import { paperWords } from "@bill-check/core/papers";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, test } from "vitest";
import { type PaperInput, type PaperKind } from "@bill-check/core";

import { samples } from "../../../../packages/core/src/papers/samples";
import { createMaker } from "./make";
import { paperOf } from "./paper-of";
import { holds, readBack } from "./read-back";

const require = createRequire(import.meta.url);
const font = (file: string) =>
  new Uint8Array(
    readFileSync(
      join(
        dirname(require.resolve("@expo-google-fonts/noto-sans/package.json")),
        file,
      ),
    ),
  );
const maker = createMaker({
  regular: font("400Regular/NotoSans_400Regular.ttf"),
  bold: font("700Bold/NotoSans_700Bold.ttf"),
});

const all = Object.entries(samples) as [string, PaperInput][];
const kinds: PaperKind[] = ["summary", "query", "item", "report"];
const make = (kind: PaperKind, input: PaperInput) =>
  kind === "summary" ? maker.summary(input) : maker.pdf(paperOf(kind, input));

describe("F6 S72 the PDFs", () => {
  test.each(all)(
    "S72.2 every paper of %s can be read back",
    async (_, input) => {
      for (const kind of kinds) {
        const pages = await readBack(make(kind, input));
        // A letter has no heading of ours: it is the family's letter to the hospital.
        if (kind === "summary" || kind === "report")
          expect(holds(pages, paperWords.names[kind]), kind).toBe(true);
        expect(pages.join("").length, kind).toBeGreaterThan(100);
        for (const block of paperOf(kind, input).blocks)
          if (block.is === "row" && maker.canDraw(block.value))
            expect(holds(pages, block.value), block.value).toBe(true);
      }
    },
  );

  test("S72.2 the rupee sign is a sign, and not a question mark", async () => {
    const pages = await readBack(
      maker.pdf(paperOf("report", samples.oneFinding)),
    );
    expect(holds(pages, "₹50.00")).toBe(true);
    expect(maker.canDraw("₹")).toBe(true);
  });

  test("B2 S68.3 the summary is one page, also with very long names", async () => {
    for (const [name, input] of all)
      expect((await readBack(maker.summary(input))).length, name).toBe(1);
  });

  test("B1 S67.1 the limits are on page 1 of the report", async () => {
    for (const [name, input] of all) {
      const [first] = await readBack(maker.pdf(paperOf("report", input)));
      expect(holds([first!], paperWords.report.limits), name).toBe(true);
    }
  });

  test("B4 S71.2 both letters end with their disclaimer, also a long one of the family's own", async () => {
    for (const kind of ["query", "item"] as const) {
      const own = "One more line of my own.\n".repeat(200);
      const pages = await readBack(
        maker.pdf(paperOf(kind, samples.oneFinding, own)),
      );
      expect(pages.length).toBeGreaterThan(1);
      expect(pages.at(-1)!.endsWith(paperWords.disclaimers[kind]), kind).toBe(
        true,
      );
    }
  });

  test("Q5 S72.3 Hindi, a tab and rare signs are never printed broken or lost", async () => {
    expect(maker.canDraw("नमस्ते")).toBe(false);
    expect(maker.canDraw("A\u{1d7d8}B")).toBe(false);
    expect(maker.canDraw("a\tb")).toBe(true);
    const own = "Ward नम five\tA\u{1d7d8}B";
    const pages = await readBack(
      maker.pdf(paperOf("query", samples.oneFinding, own)),
    );
    expect(holds(pages, "Ward ?? five A?B")).toBe(true);
  });

  test("B2 S68.3 the summary is made also of one point of very many rows", async () => {
    const result = samples.oneFinding.result!;
    const [first] = result.findings;
    const rows = Array.from({ length: 400 }, (_, i) => i + 1);
    const many = {
      ...first!,
      lineIds: rows.map((row) => `1.${row}`),
      places: rows.map((row) => ({ page: 1, serial: row, at: row })),
      cases: rows.map((row) => ({
        ...first!.cases[0]!,
        lineIds: [`1.${row}`],
      })),
    };
    const input = {
      ...samples.oneFinding,
      result: { ...result, findings: [many] },
    };
    expect((await readBack(maker.summary(input))).length).toBe(1);
  });

  test("Q5 S72.3 what the font cannot draw is a question mark", async () => {
    expect(maker.canDraw("नमस्ते 病院")).toBe(false);
    const pages = await readBack(
      maker.pdf(paperOf("query", samples.oneFinding, "Ward 病 five")),
    );
    expect(holds(pages, "Ward ? five")).toBe(true);
  });
});
