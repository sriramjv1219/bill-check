import { CannotOpen } from "./picture";
import type { BillFile, Bytes } from "./vault";

/** A file the family chose. The browser reads it from the phone only when asked. */
export type Chosen = Blob & { name: string };

/** Why a file was not added. Each has a sentence in the wording. */
export type Reason = "open";
export type Refused = { reason: Reason; names: string[] };

/** What opens files. Only a browser can. */
export type Opener = {
  redraw: (
    picture: Blob,
    maxHeight: number,
    maxWidth?: number,
  ) => Promise<Bytes>;
};

/** Enough for the place of a small picture in the list, also on a sharp screen. */
const smallHeight = 192;
const smallWidth = 144;

type Found = { about: Omit<BillFile, "place">; original: Bytes };

/** Opens a file. Returns what has to be saved, or why it cannot be added. */
async function open(file: Chosen, opener: Opener): Promise<Found | Reason> {
  const { name, type } = file;
  try {
    const small = await opener.redraw(file, smallHeight, smallWidth);
    const about = { name, type, pages: 1, password: false, small };
    return { about, original: new Uint8Array(await file.arrayBuffer()) };
  } catch (error) {
    // The phone also says it with a DOMException, such as for a file that is still only in the cloud.
    if (error instanceof CannotOpen || error instanceof DOMException)
      return "open";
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
    const found = await open(file, opener);
    signal.throwIfAborted();
    if (typeof found === "string") refuse(found, file.name);
    else await save(found.about, found.original);
    signal.throwIfAborted();
    progress();
  }
  return refused;
}
