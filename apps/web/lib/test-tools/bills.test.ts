import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { answers, billPath, type Answers } from "./bills";

const all = [...answers("60"), ...answers("more"), ...answers("photos")];

test("S18.1 every value that the 60 answer keys had before is unchanged", () => {
  const hash = createHash("sha256");
  for (const key of answers("60")) {
    const before = key.lines.map((line) => {
      const { top, bottom, ...rest } = line;
      expect(bottom).toBeGreaterThan(top!);
      return rest;
    });
    hash.update(JSON.stringify({ ...key, lines: before }));
  }
  expect(hash.digest("hex")).toBe(
    "39ced4c2f2c2114334ffe23c147d92378dfaefc35b12927d3d2b7d4005118861",
  );
});

test("S18.2 each row has a top and a bottom inside the page, in the order of the rows", () => {
  for (const { bill, lines } of [...answers("60"), ...answers("photos")])
    for (const [i, { top, bottom, page }] of lines.entries()) {
      const where = `${bill}, row ${i + 1}`;
      expect(top, where).toBeGreaterThan(0);
      expect(bottom, where).toBeLessThan(100);
      const next = lines[i + 1];
      if (next?.page === page) expect(next.top, where).toBeGreaterThan(top!);
    }
});

test("S18.2 a photo of F5 that charges above the MRP says so in its answers", () => {
  for (const { bill, lines, expected_findings = [] } of answers("photos"))
    expect(
      lines
        .filter(({ rate, mrp }) => mrp !== null && rate - mrp > 100)
        .map(({ no }) => no),
      bill,
    ).toEqual(expected_findings.map(({ line }) => line));
});

test("S18.3 the repository holds no picture and no PDF of a bill", () => {
  const files = execFileSync("git", ["ls-files", ":/"], { encoding: "utf8" });
  expect(files).toContain("test-bills/README.md");
  expect(files).not.toMatch(/\.(pdf|jpe?g|png|heic|tiff?|webp)$/im);
});

test("S18.4 every made-up file is there, or the test fails and names the command", () => {
  for (const { files } of all)
    for (const name of files) expect(existsSync(billPath(name))).toBe(true);
  expect(() => billPath("no-such-bill.pdf")).toThrow("npm run test-bills");
});

test("S18.6 the harder cases are made too", () => {
  const has = (bill: string) =>
    answers("more").find((key: Answers) => key.bill === bill);
  for (const bill of [
    "scan-with-hidden-text",
    "digital-and-scanned",
    "hindi-rows",
    "hindi-rows-photo",
    "protected",
    "no-rate-column",
    "no-rate-column-photo",
    "no-rate-no-headings",
    "only-a-grand-total",
    "only-a-grand-total-photo",
    "ruled-table",
    "ruled-table-photo",
    "dot-matrix-photo",
    "faint-photo",
    "sideways-photo",
    "sideways-left-photo",
    "upside-down-photo",
    "summary-page",
    "summary-page-photo",
  ])
    expect(has(bill), bill).toBeDefined();
  expect(has("hindi-rows")!.unread).toHaveLength(2);
});
