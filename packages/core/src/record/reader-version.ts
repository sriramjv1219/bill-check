import versions from "../data/reader-version.json" with { type: "json" };
import settings from "../data/reading.json" with { type: "json" };

// One line that says which readers and rules a bill used, in seven parts (design 03, "reader_version"). It names
// versions, never the phone or the browser.

export type ReadersUsed = {
  pdf: boolean;
  paddle: boolean;
  tesseract: boolean;
  firstAi: string | null;
  secondAi: string | null;
};

/** What the server accepts as one part, and as the whole line. */
export const versionPart = /^[a-z0-9._-]{1,40}$/;
export const isReaderVersion = (line: string) => {
  const parts = line.split("|");
  return (
    line.length <= 160 &&
    parts.length === 7 &&
    parts.every((part) => versionPart.test(part))
  );
};

export function readerVersion({
  pdf,
  paddle,
  tesseract,
  firstAi,
  secondAi,
}: ReadersUsed): string {
  const ai = (tag: string | null) =>
    tag && versionPart.test(tag) ? tag : "none";
  return [
    pdf ? versions.pdf : "none",
    paddle ? versions.paddle : "none",
    tesseract ? versions.tesseract : "none",
    versions.rules,
    ai(firstAi),
    ai(secondAi),
    settings.route,
  ].join("|");
}
