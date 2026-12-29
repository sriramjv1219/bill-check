import list from "@/readers/files.json";

// The files of the photo readers. They come from our own site, are checked against the list of the build, and stay on
// the phone, because they hold nothing about a bill.

export type ReaderFile = { name: string; size: number; sha256: string };

/** Their address. The version changes whenever one of them does. */
export const folder = `/readers/${list.version}/`;
export const files: ReaderFile[] = list.files;
/**
 * tesseract.js takes only addresses, and each thread of PaddleOCR starts from one. So these come from the browser's
 * ordinary cache. That can lose them while our own copy is still there.
 */
export const byAddress = new Set([
  "ort-threads.mjs",
  "tesseract-worker.js",
  "tesseract-core.js",
  "eng.traineddata.gz",
]);
export const totalSize = files.reduce((sum, { size }) => sum + size, 0);
