import { settings } from "@bill-check/core";
import { files, folder, totalSize, type ReaderFile } from "./files";

// Gets the reader files: from the phone if they are there, otherwise from our own site. Each one is checked before it
// is kept or used.

/** Why the files could not be had. The phone then counts as not suited for reading photos. */
export class NoTools extends Error {
  constructor(readonly why: "load_failed" | "slow_network") {
    super(why);
  }
}

type Got = Record<string, ArrayBuffer>;

/** Without a storage in the browser, or if it is full, the files are used from memory for this visit. */
let kept: Got = {};
const cacheName = "bill-check-readers";
const cache = () => caches.open(cacheName).catch(() => null);

/** A download that brings nothing for this long is stuck. */
const stuckAfter = 15_000;

const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

async function isRight(bytes: ArrayBuffer, { size, sha256 }: ReaderFile) {
  return (
    bytes.byteLength === size &&
    hex(await crypto.subtle.digest("SHA-256", bytes)) === sha256
  );
}

async function fromPhone(file: ReaderFile): Promise<ArrayBuffer | null> {
  if (kept[file.name]) return kept[file.name]!.slice(0);
  const store = await cache();
  const found = await store?.match(folder + file.name).catch(() => undefined);
  const bytes = await found?.arrayBuffer().catch(() => null);
  return bytes && (await isRight(bytes, file)) ? bytes : null;
}

/** Whether every file is on the phone. Then nothing has to be downloaded, also with data-saver on. */
export async function haveTools(): Promise<boolean> {
  const store = await cache();
  const there = await Promise.all(
    files.map(
      async ({ name }) =>
        !!kept[name] || !!(await store?.match(folder + name).catch(() => null)),
    ),
  );
  return there.every(Boolean);
}

/** One try for one file. */
async function fetchFile(
  file: ReaderFile,
  arrived: (bytes: number) => void,
  outer: AbortSignal,
): Promise<ArrayBuffer | null> {
  const own = new AbortController();
  const signal = AbortSignal.any([outer, own.signal]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(() => own.abort(), stuckAfter);
  };
  let sofar = 0;
  try {
    wait();
    const response = await fetch(folder + file.name, {
      signal,
      credentials: "omit",
      // A second try must not get the same damaged copy again.
      cache: file.name in tried ? "reload" : "default",
    });
    tried[file.name] = true;
    if (!response.ok || !response.body) return null;
    const bytes = new Uint8Array(file.size);
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      wait();
      if (sofar + value.length > file.size) {
        own.abort();
        break;
      }
      bytes.set(value, sofar);
      sofar += value.length;
      arrived(value.length);
    }
    if (sofar === file.size && (await isRight(bytes.buffer, file)))
      return bytes.buffer;
  } catch {
    outer.throwIfAborted();
  } finally {
    clearTimeout(timer);
  }
  arrived(-sofar);
  return null;
}
let tried: Record<string, true> = {};

/**
 * All files, by name. Progress is told as a share from 0 to 1, from what has really arrived. Files that are finished
 * stay on the phone, so a download that was stopped goes on where it was.
 */
export async function getTools(
  progress: (share: number) => void,
  outer: AbortSignal,
): Promise<Got> {
  const slow = new AbortController();
  const signal = AbortSignal.any([outer, slow.signal]);
  let here = 0;
  let loaded = 0;
  const tell = () => progress(Math.min(1, (here + loaded) / totalSize));
  // Judged once, after a first impression. The size is that of the files, so compression only makes it faster.
  const judge = setTimeout(() => {
    const rest = totalSize - here - loaded;
    const needed = loaded > 0 ? (rest / loaded) * 10 : Infinity;
    if (rest > 0 && needed > settings.downloadLimitSeconds) slow.abort();
  }, 10_000);
  tried = {};
  try {
    const got: Got = {};
    const missing: ReaderFile[] = [];
    for (const file of files) {
      signal.throwIfAborted();
      const bytes = await fromPhone(file);
      if (bytes) {
        got[file.name] = bytes;
        here += file.size;
        tell();
      } else missing.push(file);
    }
    const store = await cache();
    for (const file of missing) {
      const arrived = (bytes: number) => {
        loaded += bytes;
        tell();
      };
      const bytes =
        (await fetchFile(file, arrived, signal)) ??
        (await fetchFile(file, arrived, signal));
      if (!bytes) throw new NoTools("load_failed");
      got[file.name] = bytes;
      const saved = await store
        ?.put(folder + file.name, new Response(bytes.slice(0)))
        .then(
          () => true,
          () => false,
        );
      if (!saved) kept[file.name] = bytes.slice(0);
    }
    if (missing.length) await removeOldFiles();
    return got;
  } catch (error) {
    outer.throwIfAborted();
    if (slow.signal.aborted) throw new NoTools("slow_network");
    throw error instanceof NoTools ? error : new NoTools("load_failed");
  } finally {
    clearTimeout(judge);
  }
}

/** Files of an earlier version leave the phone once the new set is complete. */
async function removeOldFiles() {
  const store = await cache();
  for (const { url } of (await store?.keys().catch(() => [])) ?? [])
    if (!new URL(url).pathname.startsWith(folder)) await store!.delete(url);
}

/** For tests: as if the page had just been opened. */
export const forgetKept = () => {
  kept = {};
};
