import { CannotOpen } from "./picture";
import type { Bytes } from "./vault";

// PDFs are opened by pdf.js in a worker of its own, which ends after each file. Only its core is used: not its
// viewer, and not the part that runs scripts.

/** The PDF is protected, and the password was missing or wrong. This never says what was tried. */
export class NeedsPassword extends Error {}

/** A part of the app is not on our site any more, because a newer version was published since this page opened. */
export class Updated extends Error {}

/** A PDF that takes longer is stuck, or is made to keep the phone busy. */
const limit = 15_000;
/** The parts of the app itself come over the network, and a slow one can need this long. */
const startLimit = 120_000;

/** Nothing happened in time. */
class Late extends Error {}

/**
 * Loads pdf.js and starts its worker. Both are files of our site, and the browser keeps them. If the site answers but
 * they are gone, there is a newer version.
 */
async function start(signal?: AbortSignal) {
  let worker: Worker | undefined;
  try {
    const pdfjs = import("pdfjs-dist/legacy/build/pdf.mjs");
    pdfjs.catch(() => {}); // it is waited for below, unless the worker fails first
    worker = new Worker(new URL("./pdf.worker.ts", import.meta.url), {
      type: "module",
    });
    await heard(worker, startLimit, signal);
    return { pdfjs: await pdfjs, worker };
  } catch (error) {
    worker?.terminate();
    signal?.throwIfAborted();
    if (error instanceof Late) throw error; // slow, but not gone
    const site = await fetch("/icon.svg", { cache: "no-store" }).catch(
      () => null,
    );
    throw site?.ok ? new Updated() : error;
  }
}

/** Resolves when the worker says something for the first time. */
const heard = (worker: Worker, limit: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const once = { once: true };
    worker.addEventListener("message", () => resolve(), once);
    worker.addEventListener("error", () => reject(new Error()), once);
    signal?.addEventListener("abort", () => reject(signal.reason), once);
    setTimeout(() => reject(new Late()), limit);
  });

/**
 * Loads what a PDF needs before the family chooses one, so that a new version published meanwhile takes nothing
 * away. If it fails, it is tried again when a PDF is chosen.
 */
export const preparePdf = () =>
  start().then(
    ({ worker }) => worker.terminate(),
    () => {},
  );

/** Opens a PDF and counts its pages. The bytes are handed to the worker, so they cannot be used after this. */
export async function countPages(
  data: Bytes,
  password: string | null,
  signal: AbortSignal,
): Promise<number> {
  const { pdfjs, worker } = await start(signal);
  const port = pdfjs.PDFWorker.create({ port: worker, verbosity: 0 });
  try {
    const failed = new Promise<never>((_, reject) => {
      worker.addEventListener("error", () => reject(new CannotOpen()));
      signal.addEventListener("abort", () => reject(signal.reason));
      setTimeout(() => reject(new CannotOpen()), limit);
    });
    const opened = pdfjs.getDocument({
      data,
      password: password ?? undefined,
      worker: port,
      enableXfa: false,
      // Otherwise it would start a second worker, for drawing.
      disableWorkerRendering: true,
      verbosity: 0,
    }).promise;
    const pdf = await Promise.race([opened, failed]);
    // A damaged file can still say how many pages it has.
    await Promise.race([pdf.getPage(1), failed]);
    return pdf.numPages;
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof pdfjs.PasswordException) throw new NeedsPassword();
    throw new CannotOpen();
  } finally {
    port.destroy();
    worker.terminate();
  }
}
