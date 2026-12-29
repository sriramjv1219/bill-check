import { settings } from "@bill-check/core";
import { askSite, siteAnswers, Updated } from "../check/updated";
import { byAddress, files, folder, totalSize, type ReaderFile } from "./files";
import { anyOf } from "./signals";
import { siteCookies } from "./site-cookies";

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

/** The files by address that were downloaded or found during this visit. They are not looked for again. */
const found = new Set<string>();

/** Whether the browser's ordinary cache still has a file. This never asks the network. */
async function isCached({ name }: ReaderFile) {
  if (!byAddress.has(name) || found.has(name)) return true;
  const response = await fetch(folder + name, {
    cache: "only-if-cached",
    mode: "same-origin",
    credentials: siteCookies,
  }).catch(() => null);
  void response?.body?.cancel().catch(() => {});
  if (response?.ok) found.add(name);
  return !!response?.ok;
}

/** Whether the version of this page is gone from our site, and not only one file. */
async function isGone() {
  const answer = await askSite(`${folder}LICENCES.txt`);
  return answer?.status === 404 && (await siteAnswers());
}

async function fromPhone(file: ReaderFile): Promise<ArrayBuffer | null> {
  if (kept[file.name]) return kept[file.name]!.slice(0);
  const store = await cache();
  const copy = await store?.match(folder + file.name).catch(() => undefined);
  const bytes = await copy?.arrayBuffer().catch(() => null);
  if (!bytes || !(await isRight(bytes, file))) return null;
  return (await isCached(file)) ? bytes : null;
}

/** Whether every file is on the phone. Then nothing has to be downloaded, also with data-saver on. */
export async function haveTools(): Promise<boolean> {
  const store = await cache();
  const there = await Promise.all(
    files.map(
      async (file) =>
        !!kept[file.name] ||
        (!!(await store?.match(folder + file.name).catch(() => null)) &&
          (await isCached(file))),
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
  const signal = anyOf(outer, own.signal);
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
      credentials: siteCookies,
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
async function getAll(
  progress: (share: number) => void,
  outer: AbortSignal,
  agreed: boolean,
): Promise<Got> {
  const slow = new AbortController();
  const signal = anyOf(outer, slow.signal);
  let here = 0;
  let loaded = 0;
  const tell = () => progress(Math.min(1, (here + loaded) / totalSize));
  let judge: ReturnType<typeof setTimeout> | undefined;
  let judged = false;
  let lastPiece = 0;
  /**
   * Looks at the first 10 seconds, to see whether the rest would take too long. The size is that of the files, so
   * compression only makes it faster. A download that stands still is not slow but stuck: then it is judged again
   * once it goes on.
   */
  const startJudging = () => {
    clearTimeout(judge);
    const before = loaded;
    lastPiece = Date.now();
    judge = setTimeout(() => {
      judge = undefined;
      if (Date.now() - lastPiece > 5000) return;
      judged = true;
      if (agreed) return;
      const rest = totalSize - here - loaded;
      if ((rest / (loaded - before)) * 10 > settings.downloadLimitSeconds)
        slow.abort();
    }, 10_000);
  };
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
    startJudging();
    for (const file of missing) {
      const arrived = (bytes: number) => {
        loaded += bytes;
        if (!judge && !judged) startJudging();
        lastPiece = Date.now();
        tell();
      };
      let bytes = await fetchFile(file, arrived, signal);
      if (!bytes) {
        if (!judged) startJudging();
        bytes = await fetchFile(file, arrived, signal);
      }
      if (!bytes)
        throw (await isGone()) ? new Updated() : new NoTools("load_failed");
      found.add(file.name);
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
    if (error instanceof NoTools || error instanceof Updated) throw error;
    throw new NoTools("load_failed");
  } finally {
    clearTimeout(judge);
  }
}

/** The download that is going on, and who wants to know how far it is. */
let current: {
  got: Promise<Got>;
  tell: Set<(share: number) => void>;
  /** Of the one who began it. */
  signal: AbortSignal;
} | null = null;

/**
 * The readers can be on their way already, since the first photo was added. Then this waits for the same download. The
 * files are handed over to a reader, so only one caller can use what it gets.
 */
export async function getTools(
  progress: (share: number) => void,
  signal: AbortSignal,
  /** The family agreed to wait, so a slow connection is no reason to stop. */
  agreed = false,
): Promise<Got> {
  // One that was stopped can take a moment to end. Nobody joins it any more.
  if (!current || current.signal.aborted) {
    const tell = new Set<(share: number) => void>();
    const got = getAll(
      (share) => tell.forEach((one) => one(share)),
      signal,
      agreed,
    ).finally(() => {
      if (current?.got === got) current = null;
    });
    current = { got, tell, signal };
  }
  const { got, tell } = current;
  tell.add(progress);
  const stopped = new Promise<never>((_, reject) =>
    signal.addEventListener("abort", () => reject(signal.reason)),
  );
  stopped.catch(() => {});
  try {
    return await Promise.race([got, stopped]);
  } finally {
    tell.delete(progress);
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
  found.clear();
};
