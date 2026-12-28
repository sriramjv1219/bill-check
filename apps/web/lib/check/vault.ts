import { judge } from "./idle";
import type { Store } from "./store";
import type { Tab, TabNote } from "./tab";

// Locks a check with AES-GCM before it is stored, and opens it again with the key this tab holds.

type Bytes = Uint8Array<ArrayBuffer>;
export type Page = { name: string; type: string; bytes: Bytes };

/** The saved check is no longer there, or this tab has no key for it. */
export class Gone extends Error {}

const lock = async (key: CryptoKey, bytes: Bytes) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
  return { iv, data };
};

const unlock = async (
  key: CryptoKey,
  { iv, data }: { iv: Bytes; data: ArrayBuffer },
): Promise<Bytes> =>
  new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data),
  );

const newKey = async () => {
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
  return (await crypto.subtle.exportKey("jwk", key)).k!;
};

const openKey = ({ key }: Pick<TabNote, "key">) =>
  crypto.subtle.importKey(
    "jwk",
    { kty: "oct", k: key, alg: "A256GCM", ext: true },
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );

const toBytes = (value: unknown): Bytes =>
  new TextEncoder().encode(JSON.stringify(value));
const fromBytes = (bytes: Bytes): unknown =>
  JSON.parse(new TextDecoder().decode(bytes));

/** A page is locked in one piece: the length of its description, the description, then the file. */
function packPage({ name, type, bytes }: Page): Bytes {
  const about = toBytes({ name, type });
  const all = new Uint8Array(4 + about.length + bytes.length);
  new DataView(all.buffer).setUint32(0, about.length);
  all.set(about, 4);
  all.set(bytes, 4 + about.length);
  return all;
}

function unpackPage(all: Bytes): Page {
  const end = 4 + new DataView(all.buffer).getUint32(0);
  const about = fromBytes(all.slice(4, end)) as { name: string; type: string };
  return { ...about, bytes: all.slice(end) };
}

export function createVault(store: Store, tab: Tab, now: () => number) {
  const note = () => {
    const found = tab.read();
    if (!found) throw new Gone();
    return found;
  };

  const open = async () => {
    const found = tab.read();
    const saved = found && (await store.get(found.id));
    return saved ? fromBytes(await unlock(await openKey(found), saved)) : null;
  };

  // Checks that could not be erased. They have no key any more, and are tried again next time.
  const left = new Set<string>();

  const vault = {
    /**
     * Locks a new check. It is read back and compared before the family is told that it worked.
     * If anything fails or it is cancelled, nothing is left behind.
     */
    async begin(value: unknown, signal?: AbortSignal) {
      const mine = {
        id: crypto.randomUUID(),
        key: await newKey(),
        seen: now(),
      };
      try {
        await vault.erase(); // an earlier check in this tab
        const locked = await lock(await openKey(mine), toBytes(value));
        const times = { made: mine.seen, seen: mine.seen };
        await store.add({ id: mine.id, ...times, ...locked }, signal);
        signal?.throwIfAborted(); // it may have been too late to cancel
        tab.write(mine);
        if (JSON.stringify(await open()) !== JSON.stringify(value))
          throw new Error("the saved check came back different");
        signal?.throwIfAborted();
      } catch (error) {
        // Meanwhile, the family may have begun another one.
        if (tab.read()?.id === mine.id) tab.clear();
        // If this fails, the next erase() tries again and says so.
        await store.erase(mine.id).catch(() => left.add(mine.id));
        throw error;
      }
    },

    /** Saves with the time of the last use(), because a phone can sleep before this ends. */
    async save(value: unknown, signal?: AbortSignal) {
      const mine = note();
      const locked = await lock(await openKey(mine), toBytes(value));
      const changes = { ...locked, seen: mine.seen };
      if (!(await store.update(mine.id, changes, signal))) throw new Gone();
    },

    /** When this tab's check was last used, or null if the tab has none. */
    lastUsed: () => tab.read()?.seen ?? null,

    /** Notes in this tab that the check is being used now. */
    use() {
      const mine = tab.read();
      if (mine) tab.write({ ...mine, seen: now() });
    },

    /** Copies the time of that use to the saved check, which other tabs can see. */
    async touch() {
      const { id, seen } = note();
      if (!(await store.update(id, { seen }))) throw new Gone();
    },

    /** What was saved, or null if there is nothing or this tab has no key. Throws if it cannot be opened. */
    open,

    async addPage(page: Page, signal?: AbortSignal) {
      const mine = note();
      const locked = await lock(await openKey(mine), packPage(page));
      if (!(await store.addPage({ check: mine.id, ...locked }, signal)))
        throw new Gone();
    },

    async pages(): Promise<Page[]> {
      const mine = note();
      const key = await openKey(mine);
      const locked = await store.pages(mine.id);
      return Promise.all(
        locked.map(async (page) => unpackPage(await unlock(key, page))),
      );
    },

    /** Whether the phone still has a check, such as one of another tab. */
    anyLeft: () => store.any(),

    /** Forgets this tab's key at once, so what is left cannot be read. The rest still has to be erased. */
    forget() {
      const mine = tab.read();
      tab.clear();
      if (mine) left.add(mine.id);
    },

    /** Erases this tab's check. The key goes first, in case the rest fails. */
    async erase() {
      vault.forget();
      for (const id of left) {
        await store.erase(id);
        left.delete(id);
      }
    },

    /**
     * Erases what closed tabs left behind, once it is too old. This tab's own check is left out, because its
     * note says better when it was used.
     */
    async eraseOld() {
      const mine = tab.read()?.id;
      await store.eraseOld(({ id, seen }) => {
        // The clock is read only here. Another tab may note a use while this one waits for the storage.
        const verdict = judge(seen, now());
        return id !== mine && (verdict === "idle" || verdict === "clock");
      });
    },

    /**
     * Erases this tab's check, and every check that was begun up to this time, also one that was used after it.
     * "also" names a check that goes whatever its time says: one this tab had before the page was reloaded.
     */
    async eraseUntil(time: number, also?: string) {
      vault.forget();
      if (also) left.add(also);
      await store.eraseOld(({ id, made }) => left.has(id) || made <= time);
      left.clear();
    },

    /** Erases the checks of every tab. This tab's key goes first. */
    async eraseAll() {
      tab.clear();
      await store.eraseAll();
      left.clear();
    },
  };
  return vault;
}

export type Vault = ReturnType<typeof createVault>;
