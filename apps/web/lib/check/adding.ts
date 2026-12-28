import { kindOf, pixels } from "./kind";
import { NeedsPassword } from "./pdf";
import { CannotOpen } from "./picture";
import type { BillFile, Bytes } from "./vault";

/** A file the family chose. The browser reads it from the phone only when asked. */
export type Chosen = Blob & { name: string };

/** Why a file was not added. Each has a sentence in the wording. */
export type Reason =
  "open" | "files" | "size" | "pages" | "pixels" | "kind" | "space";
export type Refused = { reason: Reason; names: string[] };

/** What opens files. Only a browser can. */
export type Opener = {
  redraw: (
    picture: Blob,
    maxHeight: number,
    maxWidth?: number,
  ) => Promise<Bytes>;
  /** Loads what is needed to open files. Called once the family has agreed. */
  prepare: () => void;
  countPages: (
    pdf: Bytes,
    password: string | null,
    signal: AbortSignal,
  ) => Promise<number>;
};

const mostFiles = 20;
const mostPages = 60;
const mostBytes = 25 * 1024 * 1024;
const mostPixels = 60_000_000;

/** Enough for the place of a small picture in the list, also on a sharp screen. */
const smallHeight = 192;
const smallWidth = 144;

/** The browser has no more room for this website. */
const isFull = (error: unknown) =>
  error instanceof DOMException && error.name === "QuotaExceededError";

const read = async (file: Blob) => new Uint8Array(await file.arrayBuffer());

type Found = { about: Omit<BillFile, "place">; original: Bytes };

/** Opens a file. Returns what has to be saved, or why it cannot be added. */
async function open(
  file: Chosen,
  opener: Opener,
  pagesLeft: number,
  signal: AbortSignal,
): Promise<Found | Reason> {
  const { name, size } = file;
  if (size > mostBytes) return "size";
  try {
    const type = await kindOf(file);
    if (!type) return "kind";
    if (pagesLeft < 1) return "pages";
    if (type === "application/pdf") {
      const pages = await opener.countPages(await read(file), null, signal);
      if (pages > pagesLeft) return "pages";
      const about = { name, type, pages, password: false, small: null };
      return { about, original: await read(file) };
    }
    const found = await pixels(file, type);
    if (!found) return "open";
    if (found > mostPixels) return "pixels";
    // The type that the phone gave it can be as wrong as its name.
    const picture = file.slice(0, size, type);
    const small = await opener.redraw(picture, smallHeight, smallWidth);
    const about = { name, type, pages: 1, password: false, small };
    return { about, original: await read(file) };
  } catch (error) {
    // The phone also says it with a DOMException, such as for a file that is still only in the cloud.
    if (error instanceof CannotOpen || error instanceof DOMException)
      return "open";
    if (error instanceof NeedsPassword) return "open"; // S16 comes next
    throw error;
  }
}

/**
 * Adds files one after another, so that only one is in memory at a time. A file that cannot be added does not
 * stop the others. Returns the ones that were refused.
 */
export async function addFiles(
  chosen: Chosen[],
  opener: Opener,
  files: () => Pick<BillFile, "pages">[],
  save: (about: Omit<BillFile, "place">, original: Bytes) => Promise<void>,
  signal: AbortSignal,
  progress: () => void,
): Promise<Refused[]> {
  const refused: Refused[] = [];
  const refuse = (reason: Reason, name: string) => {
    const same = refused.find((other) => other.reason === reason);
    if (same) same.names.push(name);
    else refused.push({ reason, names: [name] });
  };

  for (const file of chosen) {
    const added = files();
    const pages = added.reduce((sum, { pages }) => sum + pages, 0);
    const found =
      added.length < mostFiles
        ? await open(file, opener, mostPages - pages, signal)
        : "files";
    signal.throwIfAborted();
    if (typeof found === "string") refuse(found, file.name);
    else
      try {
        await save(found.about, found.original);
      } catch (error) {
        if (!isFull(error)) throw error;
        refuse("space", file.name);
      }
    signal.throwIfAborted();
    progress();
  }
  return refused;
}
