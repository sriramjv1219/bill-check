import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Ink, PageText } from "@bill-check/core";

// What the real readers saw on the made-up photos, saved so that the rules can be tested on all of them in a second.
// They are made again with: npm run read-photos

const repository = fileURLToPath(new URL("../../../../", import.meta.url));
const saved = join(repository, "test-bills", "readings.json.gz");

export type SavedPage = {
  paddle: PageText;
  tesseract: PageText;
  ink: Ink;
  pose: { turn: number; tilt: number };
  /** How long each reader took on this computer. */
  ms: [number, number];
};

type Words = [string, number, number, number, number, number][];
type Packed = Record<
  string,
  Omit<SavedPage, "paddle" | "tesseract"> & {
    shape: number;
    paddle: Words;
    tesseract: Words;
  }
>;

/** Everything that changes what the readers see: their packages and files, and how the picture is tidied. */
export function readersNow(): Record<string, string> {
  const web = join(repository, "apps", "web");
  const { dependencies } = JSON.parse(
    readFileSync(join(web, "package.json"), "utf8"),
  );
  const code = [
    "tidy-picture.ts",
    "picture-in-worker.ts",
    "paddle.worker.ts",
    "tesseract.worker.ts",
  ].map((name) =>
    readFileSync(join(web, "lib", "readers", name), "utf8")
      // Comments and line breaks change nothing.
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
      .replace(/\s+/g, ""),
  );
  return {
    "ppu-paddle-ocr": dependencies["ppu-paddle-ocr"],
    "onnxruntime-web": dependencies["onnxruntime-web"],
    "tesseract.js": dependencies["tesseract.js"],
    files: JSON.parse(readFileSync(join(web, "readers", "files.json"), "utf8"))
      .version,
    tidying: createHash("sha256").update(code.join("\n")).digest("hex"),
  };
}

const pack = ({ words }: PageText): Words =>
  words.map(({ text, left, right, top, bottom, score }) => [
    text,
    ...([left, right, top, bottom, score ?? 1].map(
      (n) => Math.round(n * 100) / 100,
    ) as [number, number, number, number, number]),
  ]);
const unpack = (words: Words, shape: number): PageText => ({
  shape,
  words: words.map(([text, left, right, top, bottom, score]) => ({
    text,
    left,
    right,
    top,
    bottom,
    score,
  })),
});

export function saveReadings(pages: Record<string, SavedPage>) {
  const packed: Packed = {};
  for (const [name, page] of Object.entries(pages))
    packed[name] = {
      ...page,
      shape: Math.round(page.paddle.shape * 1e4) / 1e4,
      paddle: pack(page.paddle),
      tesseract: pack(page.tesseract),
    };
  writeFileSync(
    saved,
    gzipSync(JSON.stringify({ readers: readersNow(), pages: packed }), {
      level: 9,
    }),
  );
}

export function loadReadings(): {
  readers: Record<string, string>;
  pages: Map<string, SavedPage>;
} {
  if (!existsSync(saved))
    throw new Error(
      "The saved readings are missing. Make them with: npm run read-photos",
    );
  const { readers, pages } = JSON.parse(
    gunzipSync(readFileSync(saved)).toString(),
  ) as { readers: Record<string, string>; pages: Packed };
  return {
    readers,
    pages: new Map(
      Object.entries(pages).map(([name, page]) => [
        name,
        {
          ...page,
          paddle: unpack(page.paddle, page.shape),
          tesseract: unpack(page.tesseract, page.shape),
        },
      ]),
    ),
  };
}
