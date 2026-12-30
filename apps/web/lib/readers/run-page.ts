import {
  readPdfPage,
  readPhotoPage,
  settings,
  type BillRecord,
  type Carry,
  type DeviceUnfit,
  type Items,
  type PageRecord,
} from "@bill-check/core";
import { NeedsPassword } from "../check/pdf";
import { CannotOpen } from "../check/picture";
import { Updated } from "../check/updated";
import { Gone, type Bytes } from "../check/vault";
import { stopwatch, TooLate, within } from "./awake";
import { NoTools } from "./download";
import type { OpenPdf, Phone } from "./phone";
import { isCutOff } from "./cut-off";
import type { Reader, ReaderName } from "./readers";

// Does one step with one page on the phone. This is the only code that starts or stops a reader. Which step comes next
// is never decided here: that is nextReading in packages/core.

export type Desk = {
  phone: Phone;
  /** One file of the bill. It can be 25 MB, so it is asked for when it is needed and let go afterwards. */
  original: (file: number) => Promise<Bytes>;
  about: (file: number) => { type: string; password: boolean };
  /** The password of a protected PDF, or null if the family does not want to open it. */
  password: (file: number, wrong: boolean) => Promise<string | null>;
  signal: AbortSignal;
  /** The list that names the items of a bill. It is only asked for if the bill has photos. */
  items: () => Promise<Items>;
  /** Something was finished, so the time does not count as idle. */
  progress: () => void;
};

/** The phone cannot read photos. The bill goes on without its readers. */
export class Unfit extends Error {
  constructor(readonly why: DeviceUnfit) {
    super(why);
  }
}

/**
 * The file cannot be opened, or its password is not known. That is for good, so it is never said of a part of the app
 * that did not load, or of an app that was updated: those are thrown on, and the page stays as it is.
 */
class NotOpened extends Error {}

type Save = (changes: Partial<PageRecord>) => Promise<void>;

/** A page that there is no picture of. It has no text left to try either, also if it was added as a photo. */
export const cannotDraw = ({ results }: PageRecord): Partial<PageRecord> => ({
  canDraw: false,
  handledAs: "pdf",
  results: { P1: { ok: false, why: null }, ...results },
});

const seconds = (count: number) => count * 1000;
const names = ["paddle", "tesseract"] as const;

export function createPageRunner({
  phone,
  original,
  about,
  password,
  signal,
  progress,
}: Desk) {
  const isPdf = (file: number) => about(file).type === "application/pdf";
  let readers: Record<ReaderName, Reader> | null = null;
  let pagesRead = 0;
  /** For the first reader. Once it failed with several, it goes on with one: they need more of the phone. */
  let threads = phone.threads();
  let open: { file: number; pdf: OpenPdf } | null = null;

  const stopReaders = () => {
    for (const name of names) readers?.[name].stop();
    readers = null;
    pagesRead = 0;
  };
  const closePdf = () => {
    open?.pdf.close();
    open = null;
  };
  const stop = () => {
    stopReaders();
    closePdf();
  };
  signal.addEventListener("abort", stop, { once: true });

  /** Starts both readers. They have their own time limit, which is not part of a page's. */
  async function startReaders(
    bill: BillRecord,
    share: (n: number) => void,
  ): Promise<Record<ReaderName, Reader>> {
    if (readers && pagesRead < settings.restartAfterPages) return readers;
    stopReaders();
    const started: Reader[] = [];
    try {
      const agreed = bill.download === "agreed";
      const tools = await phone.getTools(share, signal, agreed);
      signal.throwIfAborted();
      const both = names.map((name) => {
        const { reader, ready } = phone.startReader(
          name,
          tools,
          name === "paddle" ? threads : 1,
        );
        started.push(reader);
        return { reader, ready };
      });
      await within(
        phone,
        seconds(settings.startLimitSeconds),
        Promise.all(both.map(({ ready }) => ready)),
      );
      signal.throwIfAborted();
      readers = { paddle: both[0]!.reader, tesseract: both[1]!.reader };
      return readers;
    } catch (error) {
      for (const reader of started) reader.stop();
      signal.throwIfAborted();
      // Only a reload helps, and the family is told so.
      if (error instanceof Updated) throw error;
      if (error instanceof NoTools) throw new Unfit(error.why);
      if (threads === 1) throw new Unfit("load_failed");
      threads = 1;
      return startReaders(bill, share);
    }
  }

  /**
   * The file as the family added it. A browser can lose what it stored, or only the connection to it. So it is asked
   * twice, and then this file fails alone.
   */
  const bytesOf = (file: number) =>
    original(file)
      .catch((error) => {
        if (error instanceof Gone) throw error;
        return original(file);
      })
      .catch((error) => {
        signal.throwIfAborted();
        throw error instanceof Gone ? error : new NotOpened();
      });

  async function openPdf(file: number): Promise<OpenPdf> {
    if (open?.file === file) return open.pdf;
    closePdf();
    let given: string | null = null;
    let isLocked = about(file).password;
    for (;;) {
      if (isLocked) {
        given = await password(file, given !== null);
        signal.throwIfAborted();
        if (given === null) throw new NotOpened();
      }
      const bytes = await bytesOf(file);
      try {
        const pdf = await phone.openPdf(bytes, given, signal);
        signal.throwIfAborted();
        open = { file, pdf };
        return pdf;
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof CannotOpen) throw new NotOpened();
        if (!(error instanceof NeedsPassword)) throw error;
        isLocked = true;
      }
    }
  }

  /** The text of a PDF page, or null if pdf.js gives no answer. */
  async function textOf({ file, at }: PageRecord) {
    const pdf = await openPdf(file);
    try {
      return await within(
        phone,
        seconds(settings.pdfLimitSeconds),
        pdf.text(at),
      );
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof Gone) throw error;
      closePdf(); // it may be stuck
      return null;
    }
  }

  /** A page as a picture. Null if it cannot be drawn. */
  async function pictureOf({ file, at }: PageRecord): Promise<{
    picture: Blob;
    cutOff: boolean;
  } | null> {
    if (!isPdf(file)) {
      let bytes;
      try {
        bytes = await bytesOf(file);
      } catch (error) {
        if (error instanceof NotOpened) return null;
        throw error;
      }
      const { type } = about(file);
      return {
        picture: new Blob([bytes], { type }),
        cutOff: isCutOff(bytes, type),
      };
    }
    let document;
    try {
      document = await openPdf(file);
    } catch (error) {
      if (error instanceof NotOpened) return null;
      throw error;
    }
    try {
      const picture = await within(
        phone,
        seconds(settings.pdfLimitSeconds),
        document.draw(at),
      );
      return { picture, cutOff: false };
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof Gone) throw error;
      closePdf();
      return null;
    }
  }

  /** P1: the text of a PDF page, read with rules. */
  async function readText(page: PageRecord, carry: Carry, save: Save) {
    let text;
    try {
      text = await textOf(page);
    } catch (error) {
      if (!(error instanceof NotOpened)) throw error;
      const results = { ...page.results, P1: { ok: false, why: null } };
      return save({ results, hasPieces: false, canDraw: false });
    }
    // Hidden text behind a scan is a guess of the scanner, so the page is read as a photo.
    if (!text?.real) {
      const results = { ...page.results, P1: { ok: false, why: null } };
      const canDraw = !text?.tooLarge;
      return save({ results, hasPieces: false, canDraw });
    }
    try {
      const pdf = readPdfPage(text, carry);
      const why = pdf.why ?? (text.slanted ? "incomplete_text" : null);
      await save({
        pdf,
        results: { ...page.results, P1: { ok: why === null, why } },
      });
    } catch (error) {
      if (error instanceof Gone || signal.aborted) throw error;
      const P1 = { ok: false, why: "pdf_failed" as const };
      await save({ results: { ...page.results, P1 } });
    }
  }

  /** O1: a photo, read by both readers at once, and compared. */
  async function readPhoto(
    page: PageRecord,
    carry: Carry,
    bill: BillRecord,
    save: Save,
    share: (share: number) => void,
  ): Promise<Partial<BillRecord>> {
    // The tab was closed on this page. It may have been the phone, short of memory.
    if (page.interruptions) threads = 1;
    const now = await startReaders(bill, share);
    progress();
    const found = await pictureOf(page);
    if (!found) {
      // Then nothing is left to try. A page that was drawn before can be back here after a reload, without its password.
      await save(cannotDraw(page));
      return {};
    }
    if (page.handledAs === "pdf") await save({ handledAs: "photo" });
    const { picture, cutOff } = found;
    const watch = stopwatch(phone);
    let { paddle, tesseract, ink, pose } = page;
    let late = false;
    let notSaved: unknown;
    /** What the second reader saw before the first one told how the page lies. */
    const unsure: Awaited<ReturnType<typeof now.tesseract.read>>[] = [];
    const keep: Save = (changes) =>
      save(changes).catch((error) => {
        notSaved = error;
        throw error;
      });
    try {
      await watch.within(
        seconds(settings.pageLimitSeconds),
        (async () => {
          const first = paddle ? null : now.paddle.read(picture);
          const early =
            first && !tesseract ? now.tesseract.read(picture) : null;
          // An error of it counts once the first reader has ended and it is waited for.
          early?.then(
            (seen) => unsure.push(seen),
            () => {},
          );
          if (first) {
            ({ pose, ...paddle } = await first);
            await keep({ paddle, pose, cutOff });
            progress();
          }
          if (!tesseract) {
            // It took the page as upright. Only the first reader finds out whether it was, so then it reads once more.
            let seen = await early;
            if (!seen || pose?.turn)
              seen = await now.tesseract.read(picture, pose ?? undefined);
            tesseract = { words: seen.words, shape: seen.shape };
            ink = seen.ink ?? null;
            await keep({ tesseract, ink });
            progress();
          }
        })(),
      );
      pagesRead++;
    } catch (error) {
      signal.throwIfAborted();
      stopReaders(); // also after an error, so that the memory is given back
      // That is no failure of a reader, so it must not send the page to AI.
      if (notSaved) throw notSaved;
      if (error instanceof Gone) throw error;
      late = error instanceof TooLate;
      if (!late) threads = 1;
    }
    // The first reader did not end, so nobody knows how the page lies. Text of a turned page gives no lines.
    const [only] = unsure;
    if (!paddle && !tesseract && only) {
      tesseract = { words: only.words, shape: only.shape };
      ink = only.ink ?? null;
    }
    const photo = readPhotoPage({ paddle, tesseract }, ink, carry);
    await save({
      tesseract,
      ink,
      cutOff,
      photo,
      results: {
        ...page.results,
        O1: { ok: photo.why === null, why: photo.why },
      },
    });
    return {
      deviceMs: bill.deviceMs + watch.spent(),
      photoPages: bill.photoPages + 1,
      timeouts: bill.timeouts + (late ? 1 : 0),
    };
  }

  return {
    /** Runs the step and saves what it gave. Returns what changed for the whole bill. Throws Unfit if no photo can be read. */
    async run(
      step: "P1" | "O1",
      page: PageRecord,
      carry: Carry,
      bill: BillRecord,
      save: Save,
      share: (share: number) => void,
    ): Promise<Partial<BillRecord>> {
      if (step === "P1") {
        await readText(page, carry, save);
        return {};
      }
      return readPhoto(page, carry, bill, save, share);
    },

    /** For AI help. Null if there is no text to be had. */
    textOf: (page: PageRecord) =>
      textOf(page).catch((error) => {
        if (error instanceof NotOpened) return null;
        throw error;
      }),
    /** For AI help. Null if the page cannot be drawn. */
    pictureOf: async (page: PageRecord) =>
      (await pictureOf(page))?.picture ?? null,
    stopReaders,
    stop,
  };
}

export type PageRunner = ReturnType<typeof createPageRunner>;
