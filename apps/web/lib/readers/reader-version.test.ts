import { expect, test } from "vitest";
import versions from "../../../../packages/core/src/data/reader-version.json" with { type: "json" };
import web from "../../package.json" with { type: "json" };

const of = (name: keyof typeof web.dependencies) => web.dependencies[name];

test("S79.3 the versions that a record names are the ones that are installed", () => {
  expect(versions.pdf).toBe(`pdfjs-${of("pdfjs-dist")}`);
  expect(versions.paddle).toMatch(`paddle-${of("ppu-paddle-ocr")}-`);
  expect(versions.tesseract).toMatch(`tess-${of("tesseract.js")}-`);
});
