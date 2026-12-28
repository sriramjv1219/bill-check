// Where locked checks are kept on the phone. Everything here is already encrypted, except two times.

export type LockedCheck = {
  /** Random. Says nothing about the family or the phone. */
  id: string;
  /** When the check was begun, so a discard that is tried again takes every check from before it. */
  made: number;
  /** When the check was last used, so an old one can be erased without its key. */
  seen: number;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
};

type Locked = Pick<LockedCheck, "iv" | "data">;

/**
 * A photo or PDF the family added: its name, its number of pages and a small picture. The file itself is stored
 * apart, so that showing the list never opens it.
 */
export type LockedFile = Locked & {
  check: string;
  /** Goes up with each file, so it is also the order they were added in. */
  place: number;
};

/** What was read on one page of a file. It goes when the file goes. */
export type LockedReading = Locked & {
  /** The file and the page in it, which name it. */
  id: string;
  check: string;
  file: number;
};

/** The file as the family added it. It has the place of its description. */
export type LockedOriginal = LockedFile;

/** A signal cancels a write: either it happened completely before that, or nothing of it is stored. */
export interface Store {
  add(check: LockedCheck, signal?: AbortSignal): Promise<void>;
  get(id: string): Promise<LockedCheck | undefined>;
  /** Changes a check that is still there. Returns false, and writes nothing, if it was erased. */
  update(
    id: string,
    changes: Partial<LockedCheck>,
    signal?: AbortSignal,
  ): Promise<boolean>;
  /** Adds a file to a check that is still there. Returns null, and writes nothing, if it was erased. */
  addFile(
    check: string,
    file: Locked,
    original: Locked,
    signal?: AbortSignal,
  ): Promise<number | null>;
  /** The descriptions of a check's files, in the order they were added. */
  files(check: string): Promise<LockedFile[]>;
  original(place: number): Promise<LockedOriginal | undefined>;
  /** Saves what was read on a page, instead of what was there. Returns false, and writes nothing, if the check is gone. */
  saveReading(reading: LockedReading, signal?: AbortSignal): Promise<boolean>;
  readings(check: string): Promise<LockedReading[]>;
  /** Erases one file, its description and what was read of it. */
  removeFile(place: number): Promise<void>;
  /** Whether any check is stored, of this tab or another. */
  any(): Promise<boolean>;
  /** Erases one check and its files. */
  erase(id: string): Promise<void>;
  /** Erases each check, with its files, that the caller calls too old. */
  eraseOld(
    tooOld: (check: { id: string; made: number; seen: number }) => boolean,
  ): Promise<void>;
  /** Erases everything, of every tab, and looks again to be sure. Throws if anything is left. */
  eraseAll(): Promise<void>;
}
