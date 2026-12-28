import type { LockedCheck, LockedPage, Store } from "./store";
import type { Leaving, Tab, TabNote } from "./tab";

// Stand-ins for the browser's storage, for unit tests. The real store is tested in the browser tests.

export function memoryStore() {
  const checks = new Map<string, LockedCheck>();
  let pages: LockedPage[] = [];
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
    async addPage(page, signal) {
      signal?.throwIfAborted();
      if (!checks.has(page.check)) return false;
      pages.push(page);
      return true;
    },
    pages: async (check) => pages.filter((page) => page.check === check),
    any: async () => checks.size > 0,
    async erase(id) {
      checks.delete(id);
      pages = pages.filter((page) => page.check !== id);
    },
    async eraseOld(tooOld) {
      for (const check of [...checks.values()])
        if (tooOld(check)) await store.erase(check.id);
    },
    async eraseAll() {
      checks.clear();
      pages = [];
    },
  };
  // The same object, so a test can replace a function to make it fail.
  return Object.assign(store, {
    all: () => ({ checks: [...checks.values()], pages }),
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
