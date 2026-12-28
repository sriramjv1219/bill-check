import { mostPages } from "@bill-check/core";
import { kindOf, pixels } from "./kind";
import { NeedsPassword } from "./pdf";
import { CannotOpen } from "./picture";
import type { BillFile, Bytes } from "./vault";

/** A file the family chose. The browser reads it from the phone only when asked. */
export type Chosen = Blob & { name: string };

/** Why a file was not added. Each has a sentence in the wording. */
export type Reason =
  "open" | "files" | "size" | "pages" | "pixels" | "kind" | "space" | "failed";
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
const mostBytes = 25 * 1024 * 1024;
const mostPixels = 60_000_000;

/** Enough for the place of a small picture in the list, also on a sharp screen. */
const smallHeight = 192;
const smallWidth = 144;

/** A phone needs a moment to hand over a file or to draw a large photo. After this, it is stuck. */
const readLimit = 30_000;

/** The browser has no more room for this website. */
const isFull = (error: unknown) =>
  error instanceof DOMException && error.name === "QuotaExceededError";

/** Asks the family for the password of a PDF. Null means that they want to use another file. */
export type Ask = (name: string, wrong: boolean) => Promise<string | null>;

type Found = { about: Omit<BillFile, "place">; original: Bytes };

/**
 * Opens a file. Returns what has to be saved, or why it cannot be added, or null if the family does not want it
 * any more.
 */
async function open(
  file: Chosen,
  pagesLeft: number,
  {
    opener,
    ask,
    wait,
    photosOnly,
  }: Pick<Check, "opener" | "ask" | "wait" | "photosOnly">,
  signal: AbortSignal,
): Promise<Found | Reason | null> {
  const { name, size } = file;
  if (size > mostBytes) return "size";
  // A file can still be in the cloud, and then the phone may never hand it over.
  const soon = <T>(step: Promise<T>) =>
    Promise.race([
      step,
      wait(readLimit).then((): never => {
        throw new CannotOpen();
      }),
    ]);
  const read = async () => new Uint8Array(await soon(file.arrayBuffer()));
  try {
    const type = await soon(kindOf(file));
    if (!type) return "kind";
    if (pagesLeft < 1) return "pages";
    if (type === "application/pdf") {
      if (photosOnly) return "kind";
      // The password stays in this function. It is asked again whenever the PDF has to be opened again.
      let given: string | null = null;
      let pages: number | undefined;
      while (pages === undefined)
        try {
          pages = await opener.countPages(await read(), given, signal);
        } catch (error) {
          if (!(error instanceof NeedsPassword)) throw error;
          given = await ask(name, given !== null);
          if (given === null) return null;
        }
      if (pages > pagesLeft) return "pages";
      const password = given !== null;
      const about = { name, type, pages, password, small: null };
      return { about, original: await read() };
    }
    const found = await soon(pixels(file, type));
    if (!found) return "open";
    if (found > mostPixels) return "pixels";
    // The type that the phone gave it can be as wrong as its name.
    const picture = file.slice(0, size, type);
    const small = await soon(opener.redraw(picture, smallHeight, smallWidth));
    const about = { name, type, pages: 1, password: false, small };
    return { about, original: await read() };
  } catch (error) {
    // The phone also says it with a DOMException, such as for a file that is still only in the cloud.
    if (error instanceof CannotOpen || error instanceof DOMException)
      return "open";
    throw error;
  }
}

/** What adding needs from the check: the files it has, and how to save another or ask for a password. */
type Check = {
  opener: Opener;
  wait: (milliseconds: number) => Promise<unknown>;
  files: () => Pick<BillFile, "pages">[];
  save: (about: Omit<BillFile, "place">, original: Bytes) => Promise<void>;
  ask: Ask;
  /** A PDF is refused, because a photo of one page is asked for. */
  photosOnly?: boolean;
};

/**
 * Adds files one after another, so that only one is in memory at a time. A file that cannot be added does not
 * stop the others. Returns the ones that were refused.
 *
 * Any other error stops adding and is thrown. By then "refused" also names the files that were not added.
 */
export async function addFiles(
  chosen: Chosen[],
  { files, save, ...tools }: Check,
  signal: AbortSignal,
  progress: () => void,
  refused: Refused[] = [],
): Promise<Refused[]> {
  const refuse = (reason: Reason, name: string) => {
    const same = refused.find((other) => other.reason === reason);
    if (same) same.names.push(name);
    else refused.push({ reason, names: [name] });
  };

  for (const [at, file] of chosen.entries()) {
    try {
      const added = files();
      const pages = added.reduce((sum, { pages }) => sum + pages, 0);
      const found =
        added.length < mostFiles
          ? await open(file, mostPages - pages, tools, signal)
          : "files";
      signal.throwIfAborted();
      if (typeof found === "string") refuse(found, file.name);
      else if (found)
        try {
          await save(found.about, found.original);
        } catch (error) {
          if (!isFull(error)) throw error;
          refuse("space", file.name);
        }
      signal.throwIfAborted();
    } catch (error) {
      for (const { name } of chosen.slice(at)) refuse("failed", name);
      throw error;
    }
    progress();
  }
  return refused;
}
