import { describe, expect, test } from "vitest";
import { halvesMatch, taxColumnOf, taxOfRow } from "./tax";

const cells = (...all: [string, string][]) =>
  all.map(([heading, text]) => ({ text, column: taxColumnOf(heading)! }));

describe("S37.5 Q21 columns of the tax", () => {
  test("are known by their headings", () => {
    expect(taxColumnOf("CGST %")).toEqual({
      name: "cgst",
      kind: "percent",
      half: "central",
    });
    expect(taxColumnOf("S.G.S.T Amt (Rs)")).toEqual({
      name: "sgst",
      kind: "amount",
      half: "state",
    });
    expect(taxColumnOf("GST")).toEqual({
      name: "gst",
      kind: null,
      half: null,
    });
    expect(
      taxOfRow(cells(["IGST %", "12%"], ["Cess Amt", "60.00"])),
    ).toBeNull();
    for (const heading of ["Amount incl. GST", "Total GST", "Taxable Value"])
      expect(taxColumnOf(heading), heading).toBeNull();
  });

  test("are added up, amounts before percentages", () => {
    expect(taxOfRow(cells(["CGST %", "2.5"], ["SGST %", "2.5%"]))).toBe("5%");
    expect(
      taxOfRow(
        cells(
          ["CGST %", "2.5"],
          ["CGST Amt", "150.00"],
          ["SGST %", "2.5"],
          ["SGST Amt", "150.00"],
        ),
      ),
    ).toBe("300.00");
    expect(taxOfRow(cells(["GST", "5.00"]))).toBe("5.00");
    expect(
      taxOfRow(
        cells(["GST %", "5"], ["CGST Amt", "150.00"], ["SGST Amt", "150.00"]),
      ),
    ).toBe("300.00");
    expect(taxOfRow([])).toBeNull();
  });

  test("give nothing where a figure can be missing or its kind is not said", () => {
    expect(taxOfRow(cells(["CGST", "150.00"], ["SGST", "150.00"]))).toBeNull();
    expect(
      taxOfRow(cells(["CGST %", "2.5"], ["SGST %", "2.5"], ["Cess Amt", "3"])),
    ).toBeNull();
    expect(halvesMatch([taxColumnOf("CGST %")!])).toBe(false);
  });
});
