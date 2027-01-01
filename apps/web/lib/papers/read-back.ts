// F6 stage 2: reads the text back out of a PDF, to check what a paper really holds. Only for tests.

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

/** The text of each page. Runs of space are one space, so that a line break in the PDF does not matter. */
export async function readBack(pdf: Uint8Array): Promise<string[]> {
  const task = getDocument({
    // A copy that is no Buffer: pdf.js refuses one, and takes what it is given.
    data: new Uint8Array(pdf),
    verbosity: 0,
  });
  const document = await task.promise;
  const pages: string[] = [];
  for (let number = 1; number <= document.numPages; number++) {
    const page = await document.getPage(number);
    const { items } = await page.getTextContent();
    pages.push(
      items
        .map((item) =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "",
        )
        .join("")
        .replace(/\s+/g, " ")
        .trim(),
    );
  }
  await task.destroy();
  return pages;
}

/** True if the words stand in the text, in order, whatever the line breaks. */
export const holds = (pages: string[], words: string) =>
  pages.join(" ").includes(words.replace(/\s+/g, " ").trim());
