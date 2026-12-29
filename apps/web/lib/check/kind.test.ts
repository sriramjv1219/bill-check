import { expect, test, vi } from "vitest";
import { kindOf, pixels, type Kind } from "./kind";

/** A file from text and numbers. Each number is one byte. */
const file = (...parts: (string | number[])[]) =>
  new Blob(
    parts.map((part) =>
      typeof part === "string"
        ? Uint8Array.from(part, (letter) => letter.charCodeAt(0))
        : new Uint8Array(part),
    ),
  );
const zeros = (n: number) => Array<number>(n).fill(0);

const jpeg = (...before: (string | number[])[]) =>
  file([0xff, 0xd8], ...before, [0xff, 0xc2, 0, 17, 8, 3, 0, 4, 0], zeros(9));
const heic = file(
  [0, 0, 0, 24],
  "ftypheic",
  zeros(40),
  "ispe",
  [0, 0, 0, 0, 0, 0, 4, 0, 0, 0, 3, 0],
  "ispe",
  [0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 2, 0],
);

// Each one is 1,024 wide and 768 high.
const files: [string, Kind, Blob][] = [
  ["a JPEG", "image/jpeg", jpeg()],
  [
    "a JPEG with a small picture inside, and padding",
    "image/jpeg",
    jpeg([0xff, 0xe1, 0, 11], [0xff, 0xc0, 0, 17, 8, 0, 1, 0, 1], [0xff]),
  ],
  [
    "a PNG",
    "image/png",
    file("\x89PNG\r\n\x1a\n", zeros(8), [0, 0, 4, 0, 0, 0, 3, 0]),
  ],
  ["a GIF", "image/gif", file("GIF89a", [0, 4, 0, 3])],
  [
    "a BMP",
    "image/bmp",
    file("BM", zeros(12), [40, 0, 0, 0, 0, 4, 0, 0, 0, 3, 0, 0]),
  ],
  [
    "a BMP from top to bottom",
    "image/bmp",
    file("BM", zeros(12), [40, 0, 0, 0, 0, 4, 0, 0, 0, 0xfd, 0xff, 0xff]),
  ],
  ["an old BMP", "image/bmp", file("BM", zeros(12), [12, 0, 0, 0, 0, 4, 0, 3])],
  [
    "a WebP",
    "image/webp",
    file("RIFF", zeros(4), "WEBPVP8 ", zeros(10), [0, 4, 0, 3]),
  ],
  [
    "a WebP without loss",
    "image/webp",
    file("RIFF", zeros(4), "WEBPVP8L", zeros(5), [0xff, 0xc3, 0xbf, 0]),
  ],
  [
    "a WebP with more in it",
    "image/webp",
    file("RIFF", zeros(4), "WEBPVP8X", zeros(8), [0xff, 3, 0, 0xff, 2, 0]),
  ],
  ["a HEIC with tiles", "image/heic", heic],
  [
    "a TIFF",
    "image/tiff",
    file(
      "II*\0",
      [8, 0, 0, 0, 2, 0],
      [0, 1, 3, 0, 1, 0, 0, 0, 0, 4, 0, 0],
      [1, 1, 4, 0, 1, 0, 0, 0, 0, 3, 0, 0],
      zeros(4),
    ),
  ],
  [
    "a TIFF, the other way",
    "image/tiff",
    file(
      "MM\0*",
      [0, 0, 0, 8, 0, 2],
      [1, 0, 0, 3, 0, 0, 0, 1, 4, 0, 0, 0],
      [1, 1, 0, 4, 0, 0, 0, 1, 0, 0, 3, 0],
      zeros(4),
    ),
  ],
];

test.each(files)(
  "S15.4 S15.5 %s is known by its first bytes, with its size",
  async (_, kind, blob) => {
    expect(await kindOf(blob)).toBe(kind);
    expect(await pixels(blob, kind)).toBe(1024 * 768);
  },
);

test.each([
  ["a PDF", "%PDF-1.7\n", "application/pdf"],
  ["a PDF with something in front", "\r\n\0junk %PDF-1.4", "application/pdf"],
  ["a TIFF", "II*\0", "image/tiff"],
  ["a TIFF, the other way", "MM\0*", "image/tiff"],
  ["an AVIF", "\0\0\0\x1cftypavif", "image/heic"],
  ["text", "BMP is only a word here, and it goes on", null],
  ["a web page", "<html><img></html>", null],
  ["a drawing with scripts", '<svg xmlns="http://www.w3.org/2000/svg">', null],
  ["a video", "\0\0\0\x1cftypisom", null],
  ["a Word file", "PK\x03\x04", null],
  ["nothing", "", null],
])("S15.5 %s", async (_, text, kind) => {
  expect(await kindOf(file(text))).toBe(kind);
});

test.each([
  ["a JPEG that ends too soon", "image/jpeg", file([0xff, 0xd8, 0xff, 0xe1])],
  [
    "a JPEG without a size",
    "image/jpeg",
    file([0xff, 0xd8, 0xff, 0xda], zeros(9)),
  ],
  ["a JPEG with noise", "image/jpeg", file([0xff, 0xd8], zeros(20))],
  ["a JPEG that stops between parts", "image/jpeg", file([0xff, 0xd8])],
  ["a PNG that ends too soon", "image/png", file("\x89PNG\r\n\x1a\n")],
  ["a HEIC without a size", "image/heic", file("\0\0\0\x18ftypheic")],
  [
    "an unknown WebP",
    "image/webp",
    file("RIFF", zeros(4), "WEBPABCD", zeros(20)),
  ],
  ["a TIFF", "image/tiff", file("II*\0", zeros(100))],
  [
    "a TIFF of more than one page",
    "image/tiff",
    file(
      "II*\0",
      [8, 0, 0, 0, 2, 0],
      [0, 1, 3, 0, 1, 0, 0, 0, 0, 4, 0, 0],
      [1, 1, 3, 0, 1, 0, 0, 0, 0, 3, 0, 0],
      [8, 0, 0, 0],
    ),
  ],
] as [string, Kind, Blob][])(
  "S15.4 %s has no size, so it is not opened",
  async (_, kind, blob) => {
    expect(await pixels(blob, kind)).toBeNull();
  },
);

test("S15.4 a JPEG made of many tiny parts does not keep the phone busy", async () => {
  const bytes = new Uint8Array(1_000_000).fill(0xff);
  bytes[1] = 0xd8;
  const file = new Blob([bytes]);
  const read = vi.spyOn(file, "slice");
  expect(await pixels(file, "image/jpeg")).toBeNull();
  expect(read.mock.calls.length).toBeLessThanOrEqual(2000);
});
