import type {
  LockedCheck,
  LockedFile,
  LockedOriginal,
  LockedReading,
  Store,
} from "./store";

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
    const request = indexedDB.open(databaseName, 3);
    request.onupgradeneeded = ({ oldVersion }) => {
      const db = request.result;
      if (oldVersion < 1) db.createObjectStore("checks", { keyPath: "id" });
      if (oldVersion < 2) {
        // The first version had a place for pages, but no screen that added any.
        if (oldVersion === 1) db.deleteObjectStore("pages");
        db.createObjectStore("files", {
          keyPath: "place",
          autoIncrement: true,
        }).createIndex("check", "check");
        db.createObjectStore("pages", { keyPath: "place" });
      }
      const readings = db.createObjectStore("readings", { keyPath: "id" });
      readings.createIndex("check", "check");
      readings.createIndex("file", "file");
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

const names = ["checks", "files", "pages", "readings"] as const;
type Stores = Record<(typeof names)[number], IDBObjectStore>;

async function run<T>(
  mode: IDBTransactionMode,
  work: (stores: Stores) => Promise<T>,
  signal?: AbortSignal,
) {
  const db = await open();
  signal?.throwIfAborted();
  let cancel: (() => void) | undefined;
  try {
    const transaction = db.transaction(names, mode);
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
      work({
        checks: transaction.objectStore("checks"),
        files: transaction.objectStore("files"),
        pages: transaction.objectStore("pages"),
        readings: transaction.objectStore("readings"),
      }),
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

async function eraseReadings(index: IDBIndex, key: IDBValidKey) {
  const { objectStore } = index;
  for (const id of await result(index.getAllKeys(key))) objectStore.delete(id);
}

async function eraseCheck(
  id: string,
  { checks, files, pages, readings }: Stores,
) {
  checks.delete(id);
  await eraseReadings(readings.index("check"), id);
  for (const place of await result(files.index("check").getAllKeys(id))) {
    files.delete(place);
    pages.delete(place);
  }
}

export const indexedDbStore: Store = {
  add: (check, signal) =>
    run(
      "readwrite",
      async ({ checks }) => void (await result(checks.add(check))),
      signal,
    ),

  get: (id) =>
    run("readonly", ({ checks }) =>
      result<LockedCheck | undefined>(checks.get(id)),
    ),

  update: (id, changes, signal) =>
    run(
      "readwrite",
      async ({ checks }) => {
        const check = await result<LockedCheck | undefined>(checks.get(id));
        if (!check) return false;
        checks.put({ ...check, ...changes });
        return true;
      },
      signal,
    ),

  addFile: (check, file, original, signal) =>
    run(
      "readwrite",
      async ({ checks, files, pages }) => {
        if (!(await result(checks.getKey(check)))) return null;
        const place = Number(await result(files.add({ ...file, check })));
        pages.add({ ...original, check, place });
        return place;
      },
      signal,
    ),

  files: (check) =>
    run("readonly", ({ files }) =>
      result<LockedFile[]>(files.index("check").getAll(check)),
    ),

  original: (place) =>
    run("readonly", ({ pages }) =>
      result<LockedOriginal | undefined>(pages.get(place)),
    ),

  removeFile: (place) =>
    run("readwrite", async ({ files, pages, readings }) => {
      files.delete(place);
      pages.delete(place);
      await eraseReadings(readings.index("file"), place);
    }),

  saveReading: (reading, signal) =>
    run(
      "readwrite",
      async ({ checks, readings }) => {
        if (!(await result(checks.getKey(reading.check)))) return false;
        readings.put(reading);
        return true;
      },
      signal,
    ),

  readings: (check) =>
    run("readonly", ({ readings }) =>
      result<LockedReading[]>(readings.index("check").getAll(check)),
    ),

  async any() {
    if (!(await mayExist())) return false;
    return (await run("readonly", ({ checks }) => result(checks.count()))) > 0;
  },

  erase: (id) => run("readwrite", (stores) => eraseCheck(id, stores)),

  async eraseOld(tooOld) {
    if (!(await mayExist())) return;
    await run("readwrite", async (stores) => {
      for (const check of await result<LockedCheck[]>(stores.checks.getAll()))
        if (tooOld(check)) await eraseCheck(check.id, stores);
    });
  },

  async eraseAll() {
    if (!(await mayExist())) return;
    await run("readwrite", async (stores) => {
      for (const name of names) stores[name].clear();
    });
    const left = await run("readonly", (stores) =>
      Promise.all(names.map((name) => result(stores[name].count()))),
    );
    if (left.some(Boolean)) throw new Error("something was not erased");
  },
};
