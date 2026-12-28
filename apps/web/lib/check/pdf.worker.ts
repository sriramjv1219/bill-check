// The part of pdf.js that opens a PDF. It has no access to the page, the key or the storage.
import "pdfjs-dist/legacy/build/pdf.worker.mjs";
import { pictureTooLarge } from "./pdf-messages";

// pdf.js only warns about these. A warning can hold words of the bill, so none is written anywhere.
console.warn = (text: unknown) => {
  if (String(text).includes("exceeded maximum allowed size"))
    self.postMessage(pictureTooLarge);
};
console.log = console.warn;
