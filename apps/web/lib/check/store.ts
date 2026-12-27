// Where locked checks are kept on the phone. Everything here is already encrypted, except the time.

export type LockedCheck = {
  /** Random. Says nothing about the family or the phone. */
  id: string;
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

export interface Store {
  add(check: LockedCheck): Promise<void>;
  get(id: string): Promise<LockedCheck | undefined>;
  /** Changes a check that is still there. Returns false, and writes nothing, if it was erased. */
  update(id: string, changes: Partial<LockedCheck>): Promise<boolean>;
  /** Adds a page to a check that is still there. Returns false, and writes nothing, if it was erased. */
  addPage(page: LockedPage): Promise<boolean>;
  /** The pages of a check, in the order they were added. */
  pages(check: string): Promise<LockedPage[]>;
  /** Erases one check and its pages. */
  erase(id: string): Promise<void>;
  /** Erases each check, with its pages, whose last use makes it too old. */
  eraseOld(
    tooOld: (check: { id: string; seen: number }) => boolean,
  ): Promise<void>;
  /** Erases everything, of every tab, and looks again to be sure. Throws if anything is left. */
  eraseAll(): Promise<void>;
}
