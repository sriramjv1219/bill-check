import type { LockedCheck, LockedPage, Store } from "./store";

// The store in the browser's IndexedDB. Each function is one transaction: it happens completely or not at all.

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    // There is no error if we cancelled it ourselves.
    transaction.onabort = () =>
      reject(transaction.error ?? new DOMException("cancelled", "AbortError"));
  });

const databaseName = "bill-check";
let opened: Promise<IDBDatabase> | undefined;

function open() {
  opened ??= (async () => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("checks", { keyPath: "id" });
      request.result
        .createObjectStore("pages", { autoIncrement: true })
        .createIndex("check", "check");
    };
    const db = await result(request);
    // The browser can close it, such as when a family clears the site's data. Then open it again next time.
    db.onclose = () => (opened = undefined);
    db.onversionchange = () => {
      db.close();
      opened = undefined;
    };
    return db;
  })();
  opened.catch(() => (opened = undefined));
  return opened;
}

async function run<T>(
  mode: IDBTransactionMode,
  work: (checks: IDBObjectStore, pages: IDBObjectStore) => Promise<T>,
  signal?: AbortSignal,
) {
  const db = await open();
  signal?.throwIfAborted();
  let cancel: (() => void) | undefined;
  try {
    const transaction = db.transaction(["checks", "pages"], mode);
    const done = finished(transaction);
    cancel = () => {
      try {
        transaction.abort();
      } catch {
        // It is already being written, so it cannot be cancelled. Then it ends as it would have.
      }
    };
    signal?.addEventListener("abort", cancel);
    const [value] = await Promise.all([
      work(transaction.objectStore("checks"), transaction.objectStore("pages")),
      done,
    ]);
    return value;
  } catch (error) {
    // The browser can drop the connection without saying so, such as Safari on a page left in the background.
    // The next try opens a new one. Nothing is tried again here, so nothing is saved twice.
    opened = undefined;
    db.close();
    throw error;
  } finally {
    if (cancel) signal?.removeEventListener("abort", cancel);
  }
}

/**
 * Looking for something to erase must not create the storage: before agreeing, nothing is kept at all. True
 * also where the browser cannot list what there is, as in older versions of Firefox.
 */
async function mayExist() {
  const all = await indexedDB.databases?.();
  return !all || all.some(({ name }) => name === databaseName);
}

async function eraseCheck(
  id: string,
  checks: IDBObjectStore,
  pages: IDBObjectStore,
) {
  checks.delete(id);
  for (const key of await result(pages.index("check").getAllKeys(id)))
    pages.delete(key);
}

export const indexedDbStore: Store = {
  add: (check, signal) =>
    run(
      "readwrite",
      async (checks) => void (await result(checks.add(check))),
      signal,
    ),

  get: (id) =>
    run("readonly", (checks) =>
      result<LockedCheck | undefined>(checks.get(id)),
    ),

  update: (id, changes, signal) =>
    run(
      "readwrite",
      async (checks) => {
        const check = await result<LockedCheck | undefined>(checks.get(id));
        if (!check) return false;
        checks.put({ ...check, ...changes });
        return true;
      },
      signal,
    ),

  addPage: (page, signal) =>
    run(
      "readwrite",
      async (checks, pages) => {
        if (!(await result(checks.getKey(page.check)))) return false;
        pages.add(page);
        return true;
      },
      signal,
    ),

  pages: (check) =>
    run("readonly", (_, pages) =>
      result<LockedPage[]>(pages.index("check").getAll(check)),
    ),

  async any() {
    if (!(await mayExist())) return false;
    return (await run("readonly", (checks) => result(checks.count()))) > 0;
  },

  erase: (id) =>
    run("readwrite", (checks, pages) => eraseCheck(id, checks, pages)),

  async eraseOld(tooOld) {
    if (!(await mayExist())) return;
    await run("readwrite", async (checks, pages) => {
      for (const check of await result<LockedCheck[]>(checks.getAll()))
        if (tooOld(check)) await eraseCheck(check.id, checks, pages);
    });
  },

  async eraseAll() {
    if (!(await mayExist())) return;
    await run("readwrite", async (checks, pages) => {
      checks.clear();
      pages.clear();
    });
    const left = await run("readonly", (checks, pages) =>
      Promise.all([result(checks.count()), result(pages.count())]),
    );
    if (left.some(Boolean)) throw new Error("something was not erased");
  },
};
