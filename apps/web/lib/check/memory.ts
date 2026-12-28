import type { Chosen, Opener } from "./adding";
import { NeedsPassword } from "./pdf";
import { CannotOpen } from "./picture";
import type {
  LockedCheck,
  LockedFile,
  LockedOriginal,
  LockedReading,
  Store,
} from "./store";
import type { Leaving, Tab, TabNote } from "./tab";
import type { BillFile } from "./vault";

// Stand-ins for the browser's storage, for unit tests. The real store is tested in the browser tests.

export function memoryStore() {
  const checks = new Map<string, LockedCheck>();
  let files: LockedFile[] = [];
  let pages: LockedOriginal[] = [];
  let readings: LockedReading[] = [];
  let last = 0;
  const store: Store = {
    async add(check, signal) {
      signal?.throwIfAborted();
      checks.set(check.id, check);
    },
    get: async (id) => checks.get(id),
    async update(id, changes, signal) {
      signal?.throwIfAborted();
      const check = checks.get(id);
      if (check) checks.set(id, { ...check, ...changes });
      return !!check;
    },
    async addFile(check, file, original, signal) {
      signal?.throwIfAborted();
      if (!checks.has(check)) return null;
      const place = ++last;
      files.push({ ...file, check, place });
      pages.push({ ...original, check, place });
      return place;
    },
    files: async (check) => files.filter((file) => file.check === check),
    original: async (place) => pages.find((page) => page.place === place),
    async removeFile(place) {
      files = files.filter((file) => file.place !== place);
      pages = pages.filter((page) => page.place !== place);
      readings = readings.filter(({ file }) => file !== place);
    },
    async saveReading(reading, signal) {
      signal?.throwIfAborted();
      if (!checks.has(reading.check)) return false;
      readings = [...readings.filter(({ id }) => id !== reading.id), reading];
      return true;
    },
    readings: async (check) => readings.filter((one) => one.check === check),
    any: async () => checks.size > 0,
    async erase(id) {
      checks.delete(id);
      files = files.filter((file) => file.check !== id);
      pages = pages.filter((page) => page.check !== id);
      readings = readings.filter((one) => one.check !== id);
    },
    async eraseOld(tooOld) {
      for (const check of [...checks.values()])
        if (tooOld(check)) await store.erase(check.id);
    },
    async eraseAll() {
      checks.clear();
      files = [];
      pages = [];
      readings = [];
    },
  };
  // The same object, so a test can replace a function to make it fail.
  return Object.assign(store, {
    all: () => ({ checks: [...checks.values()], files, pages, readings }),
  });
}

export function memoryTab(): Tab {
  let note: TabNote | null = null;
  let leaving: Leaving | null = null;
  return {
    read: () => note,
    write: (next) => void (note = next),
    clear: () => void (note = null),
    leaving: () => leaving,
    leave: (next) => void (leaving = next),
  };
}

/** What is known of a made-up file, for tests that need one to be there. */
export const madeUpFile = (name = "a"): Omit<BillFile, "place"> => ({
  name,
  type: "image/jpeg",
  pages: 1,
  password: false,
  small: null,
});

/** A file as the family chooses it: the start of a very small photo, then a text. */
export const madeUpPhoto = (name: string, text = name): Chosen => {
  const start = [0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 1, 0, 1];
  return Object.assign(new Blob([new Uint8Array(start), text]), { name });
};

export const madeUpPdf = (name: string, text: string): Chosen =>
  Object.assign(new Blob([`%PDF-1.7 ${text}`]), { name });

/** Opens made-up files by what is written in them, because unit tests have no browser to draw with. */
export const madeUpOpener: Opener = {
  async redraw(picture) {
    const text = await picture.text();
    if (text.includes("damaged")) throw new CannotOpen();
    return new TextEncoder().encode(`small ${text}`);
  },
  prepare: () => {},
  async countPages(pdf, password) {
    const text = new TextDecoder().decode(pdf);
    // A PDF with "password abc" in it opens only with abc.
    const right = /password (\w+)/.exec(text)?.[1];
    if (right && right !== password) throw new NeedsPassword();
    if (text.includes("damaged")) throw new CannotOpen();
    return Number(/(\d+) pages/.exec(text)![1]);
  },
};
