import type { OpenPdf } from "../readers/phone";
import { readPdfText } from "../readers/pdf-text";
import { CannotOpen } from "./picture";
import { pictureTooLarge } from "./pdf-messages";
import type { Bytes } from "./vault";
import files from "@/readers/pdf.json";

// PDFs are opened by pdf.js in a worker of its own, which ends after each file. Only its core is used: not its
// viewer, and not the part that runs scripts.

const pdfVersion = files.version;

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

/** A picture in a PDF can be small as a file and huge when it is opened. */
const mostPixels = 40_000_000;

/** What pdf.js needs besides its code: how old fonts number their letters, plain fonts, and how scans are packed. */
const folder = `/readers/pdf-${pdfVersion}/`;

/** The bytes are handed to the worker, so they cannot be used after this. */
async function open(data: Bytes, password: string | null, signal: AbortSignal) {
  const { pdfjs, worker } = await start(signal);
  // Our worker keeps the warnings of pdf.js to itself, because they can hold words of the bill.
  const port = pdfjs.PDFWorker.create({ port: worker, verbosity: 1 });
  let stopped = false;
  const close = () => {
    if (stopped) return;
    stopped = true;
    port.destroy();
    worker.terminate();
  };
  const failed = new Promise<never>((_, reject) => {
    worker.addEventListener("error", () => reject(new CannotOpen()));
    signal.addEventListener("abort", () => reject(signal.reason));
  });
  failed.catch(() => {});
  signal.addEventListener("abort", close);
  const address = new URL(folder, location.origin).href;
  const opened = pdfjs.getDocument({
    data,
    password: password ?? undefined,
    worker: port,
    enableXfa: false,
    // Otherwise it would start a second worker, for drawing.
    disableWorkerRendering: true,
    maxImageSize: mostPixels,
    cMapUrl: `${address}cmaps/`,
    standardFontDataUrl: `${address}fonts/`,
    wasmUrl: `${address}wasm/`,
    iccUrl: `${address}colours/`,
    verbosity: 0,
  }).promise;
  try {
    const limited = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new CannotOpen()), limit);
    });
    const pdf = await Promise.race([opened, failed, limited]);
    // A damaged file can still say how many pages it has.
    await Promise.race([pdf.getPage(1), failed, limited]);
    return { pdfjs, pdf, worker, failed, close };
  } catch (error) {
    close();
    signal.throwIfAborted();
    if (error instanceof pdfjs.PasswordException) throw new NeedsPassword();
    throw new CannotOpen();
  }
}

/** Opens a PDF and counts its pages. */
export async function countPages(
  data: Bytes,
  password: string | null,
  signal: AbortSignal,
): Promise<number> {
  const { pdf, close } = await open(data, password, signal);
  close();
  return pdf.numPages;
}

/** The longest side of a drawn page, in pixels. The readers make it smaller themselves. */
const drawnSize = 2400;

/** Opens a PDF to read or draw its pages. It stays open until it is closed. */
export async function openPdf(
  data: Bytes,
  password: string | null,
  signal: AbortSignal,
): Promise<OpenPdf> {
  const { pdfjs, pdf, worker, failed, close } = await open(
    data,
    password,
    signal,
  );
  let tooLarge = false;
  worker.addEventListener("message", ({ data }) => {
    if (data === pictureTooLarge) tooLarge = true;
  });
  const soon = <T>(job: Promise<T>) => Promise.race([job, failed]);
  return {
    async text(number) {
      const page = await soon(pdf.getPage(number));
      tooLarge = false;
      const text = await soon(readPdfText(page, pdfjs.OPS));
      page.cleanup();
      // Such a picture is left out, so the page can never be complete.
      return { ...text, real: text.real && !tooLarge, tooLarge };
    },
    async draw(number) {
      const page = await soon(pdf.getPage(number));
      const size = page.getViewport({ scale: 1 });
      const scale = drawnSize / Math.max(size.width, size.height);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      try {
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        tooLarge = false;
        await soon(
          page.render({ canvas, viewport, background: "white" }).promise,
        );
        if (tooLarge) throw new CannotOpen();
        const drawn = await new Promise<Blob | null>((done) =>
          canvas.toBlob(done, "image/jpeg", 0.92),
        );
        if (!drawn) throw new CannotOpen();
        return drawn;
      } finally {
        canvas.width = canvas.height = 0;
        page.cleanup();
      }
    },
    close,
  };
}
