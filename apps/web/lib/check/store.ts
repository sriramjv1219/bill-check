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

export type LockedPage = {
  check: string;
  iv: Uint8Array<ArrayBuffer>;
  /** The page and its file name. */
  data: ArrayBuffer;
};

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
  /** Adds a page to a check that is still there. Returns false, and writes nothing, if it was erased. */
  addPage(page: LockedPage, signal?: AbortSignal): Promise<boolean>;
  /** The pages of a check, in the order they were added. */
  pages(check: string): Promise<LockedPage[]>;
  /** Whether any check is stored, of this tab or another. */
  any(): Promise<boolean>;
  /** Erases one check and its pages. */
  erase(id: string): Promise<void>;
  /** Erases each check, with its pages, that the caller calls too old. */
  eraseOld(
    tooOld: (check: { id: string; made: number; seen: number }) => boolean,
  ): Promise<void>;
  /** Erases everything, of every tab, and looks again to be sure. Throws if anything is left. */
  eraseAll(): Promise<void>;
}
