import {
  afterAdding,
  inBill,
  isFinished,
  newBill,
  newPage,
  renumbered,
  statusOf,
  type BillRecord,
  type Items,
  type PageRecord,
} from "@bill-check/core";
import { folder } from "../readers/files";
import type { Phone } from "../readers/phone";
import {
  runBill,
  type Book,
  type Now,
  type Outcome,
} from "../readers/run-bill";
import type { Ask } from "./adding";
import { Gone, type BillFile, type Vault } from "./vault";
import { Stopped, type Work } from "./work";

// The reading of one bill, as the check sees it: which pages there are, what is saved of them, and how it goes on after
// a reload or a tap. What happens with a page is decided in packages/core and done in lib/readers.

export type ReadingView = {
  bill: BillRecord;
  /** In the order of the bill. */
  pages: PageRecord[];
  /** What is going on, or null if nothing is. */
  now: Now | null;
  /** After a reload: the page that reading went on from. */
  carriedOn: number | null;
};

const isPdf = ({ type }: BillFile) => type === "application/pdf";

/** The files the family added, without the photos that replace a page. */
export const billFiles = (files: BillFile[]) =>
  files.filter(({ instead }) => !instead);

/** The file and number behind each page of the bill. A clearer photo of a page takes its place. */
export const placesOf = (files: BillFile[]) =>
  billFiles(files).flatMap((file) =>
    Array.from({ length: file.pages }, (_, i) => {
      const at = i + 1;
      const better = files.findLast(
        ({ instead }) => instead?.file === file.place && instead.at === at,
      );
      return better ? { file: better, at: 1 } : { file, at };
    }),
  );

/** Which page of which file this page was at first, also if a photo replaced it since. */
export const originalOf = (
  files: BillFile[],
  { file, at }: { file: number; at: number },
) => files.find(({ place }) => place === file)?.instead ?? { file, at };

const isLater = (files: BillFile[], place: number) =>
  !!files.find((file) => file.place === place)?.later;

/** Every page of the bill, with what is known of it, without those that an answer removed, in the order of F4. */
export const pagesOf = (
  files: BillFile[],
  known: PageRecord[],
  bill: Pick<BillRecord, "removed" | "order"> = {},
): PageRecord[] =>
  inBill(
    placesOf(files).map(({ file, at }) => ({
      file: file.place,
      at,
      page: known.find(
        (page) => page.file === file.place && page.at === at,
      ) ?? {
        ...newPage(file.place, at, isPdf(file) ? "pdf" : "photo"),
        // F4 S64: a clearer photo of an added page is an added page too.
        ...(isLater(
          files,
          originalOf(files, { file: file.place, at }).file,
        ) && {
          added: true as const,
        }),
      },
    })),
    bill,
  ).map(({ page }) => page);

/** The pages, from 1, that the family can be asked about: AI said that they cannot be read. */
export const hardPages = ({ bill, pages }: ReadingView) =>
  pages.flatMap((page, i) =>
    page.results.O3?.error === "UNREADABLE" &&
    !page.leftOut &&
    isFinished(bill, page, i + 1)
      ? [i + 1]
      : [],
  );

/** Whether anything on the bill was read. */
export const isAnyRead = ({ bill, pages }: ReadingView) =>
  pages.some((page, i) =>
    ["read", "partly"].includes(statusOf(bill, page, i + 1) ?? ""),
  );

type Host = {
  vault: Vault;
  phone: Phone;
  work: Work;
  files: () => BillFile[];
  view: () => ReadingView | null;
  show: (changes: Partial<ReadingView>) => void;
  /** Both save on the phone, and end only when that is done. */
  keepPage: (page: PageRecord) => Promise<void>;
  keepBill: (bill: BillRecord) => Promise<void>;
  ask: Ask;
  items: () => Promise<Items>;
  /** The password was right, so it need not be asked about any more. */
  opened: () => void;
};

export function createReading({
  vault,
  phone,
  work,
  files,
  view,
  show,
  keepPage,
  keepBill,
  ask,
  items,
  opened,
}: Host) {
  /** Passwords live only here, so they are gone after a reload. */
  const passwords = new Map<number, string>();
  /** The PDFs that the family goes on without. They are not asked about again for each page. */
  const declined = new Set<number>();
  let running = false;
  let preparing = false;

  const bookFor = (signal: AbortSignal): Book => {
    const now = () => {
      signal.throwIfAborted();
      return view()!;
    };
    return {
      bill: () => now().bill,
      pages: () => now().pages,
      // A result counts only once it is saved, so it is shown after that.
      async saveBill(changes) {
        const bill = { ...now().bill, ...changes };
        await keepBill(bill);
        if (now()) show({ bill });
      },
      async savePage(index, changes) {
        const page = { ...now().pages[index]!, ...changes };
        await keepPage(page);
        show({ pages: now().pages.with(index, page) });
      },
      show(next) {
        if (now()) show({ now: next });
      },
    };
  };

  const about = (place: number) =>
    files().find((file) => file.place === place)!;

  async function password(place: number, wrong: boolean) {
    if (declined.has(place)) return null;
    if (wrong) passwords.delete(place);
    const known = passwords.get(place);
    if (known !== undefined) return known;
    const given = await ask(about(place).name, wrong);
    if (given === null) declined.add(place);
    else passwords.set(place, given);
    return given;
  }

  const change = async (
    pages: PageRecord[],
    changes: (page: PageRecord, index: number) => Partial<PageRecord> | null,
    keep = keepPage,
  ) => {
    const next = [...pages];
    for (const [i, page] of pages.entries()) {
      const found = changes(page, i);
      if (!found) continue;
      next[i] = { ...page, ...found };
      await keep(next[i]);
    }
    return next;
  };

  /**
   * A connection that was slow once can be a good one now, so the readers are tried again. Not if the family said no to
   * the download, or is being asked about it.
   */
  const canBeFast = ({ deviceUnfit, download, noHelp }: BillRecord) =>
    deviceUnfit === "slow_network" && download !== "declined" && !noHelp;

  return {
    isRunning: () => running,

    /** Notes the password that opened a PDF when it was added, so that it is asked only once. */
    notePassword: (place: number, given: string) =>
      void passwords.set(place, given),

    /** Gets the readers in the background as soon as there is a photo, so that the family waits less later. */
    async prepare() {
      if (preparing || phone.lacks() || phone.saves()) return;
      if (files().every(isPdf)) return;
      preparing = true;
      try {
        await work.run(async (signal, progress) => {
          if (await phone.haveTools()) return;
          await phone.getTools(progress, signal, false);
        });
      } catch {
        // It is tried again when the bill is read.
      } finally {
        preparing = false;
      }
    },

    /**
     * What is known of each page, for a bill that begins or goes on with other pages. With "takeRest", the pages that
     * the family stopped waiting for are read after all.
     */
    async begin({ takeRest = false } = {}) {
      const known = view();
      const bill = known?.bill ?? newBill(folder);
      const { deviceUnfit, download } = bill;
      const again = deviceUnfit === "load_failed" || canBeFast(bill);
      const all = pagesOf(files(), known?.pages ?? [], bill);
      // F4 S64.5: pages that are new to a bill that was read. A clearer photo of a page is not one.
      const hasNew = all.some(
        ({ added, file, results }) =>
          added &&
          !Object.keys(results).length &&
          !files().find(({ place }) => place === file)?.instead,
      );
      const answers = hasNew ? afterAdding(bill) : bill.answers;
      const pages = await change(all, (page) =>
        takeRest && page.leftOut === "stopped" ? { leftOut: null } : null,
      );
      const own = renumbered(bill, pages);
      return {
        // A new try: AI may be able to help again, a download that failed can work, and one that was declined is
        // asked about again. What this phone lacks does not change.
        bill: {
          ...own.bill,
          ...(answers && { answers }),
          // Something can be read again, so the first look opens again.
          firstLookLeft: false,
          noHelp: null,
          deviceUnfit: again ? null : deviceUnfit,
          download: download === "declined" ? null : download,
        },
        pages: own.pages,
        now: null,
        carriedOn: null,
      } satisfies ReadingView;
    },

    /** Puts the pages back after a reload. A step that was running was interrupted. */
    async comeBack(
      bill: BillRecord,
      saved: PageRecord[],
    ): Promise<ReadingView> {
      let unfit = canBeFast(bill) ? null : bill.deviceUnfit;
      // A phone too full to save this is no reason to lose the bill.
      const keepIfPossible = (page: PageRecord) =>
        keepPage(page).catch((error) => {
          if (error instanceof Gone) throw error;
        });
      const interrupted = (page: PageRecord): Partial<PageRecord> | null => {
        if (!page.running) return null;
        const interruptions = page.interruptions + 1;
        if (interruptions < 2) return { running: null, interruptions };
        // Twice on the same page: the phone probably has too little memory. Trying again would close the tab again.
        unfit = "interrupted";
        const failed = { ok: false, why: null };
        return {
          running: null,
          interruptions,
          handledAs: "photo",
          results: {
            ...(page.pdf || page.hasPieces ? { P1: failed } : {}),
            ...page.results,
            O1: { ok: false, why: "reader_failed" },
          },
        };
      };
      const pages = await change(
        pagesOf(files(), saved, bill),
        interrupted,
        keepIfPossible,
      );
      const now = { ...bill, deviceUnfit: unfit };
      // Otherwise the next reload would start the readers again.
      if (unfit !== bill.deviceUnfit)
        await keepBill(now).catch((error) => {
          if (error instanceof Gone) throw error;
        });
      const done = pages.map((page, i) => isFinished(now, page, i + 1));
      const from = done.indexOf(false) + 1;
      // Pages can have been taken out since the bill was read.
      return {
        ...renumbered(now, pages),
        now: null,
        carriedOn: from > 1 ? from : null,
      };
    },

    /**
     * Reads until nothing more can be done, or until the family is needed. "looks" has the doubtful parts looked at
     * again, after the first look is shown. Null if it was stopped.
     */
    async run(
      how?: { byItself: boolean },
      part?: "pages" | "looks",
    ): Promise<Outcome | null> {
      if (running) return null;
      running = true;
      declined.clear();
      try {
        return await work.run(
          (signal, progress) =>
            runBill(
              bookFor(signal),
              {
                phone,
                original: vault.original,
                about,
                password,
                items,
                signal,
                progress() {
                  opened();
                  progress();
                },
              },
              part,
            ),
          how,
        );
      } catch (error) {
        if (error instanceof Stopped) return null;
        throw error;
      } finally {
        running = false;
      }
    },

    /** "Try again": what AI could not read is asked once more. What it did read stays. */
    async forgetFailed() {
      const { pages } = view()!;
      show({
        pages: await change(pages, ({ crops = [], results }) => {
          const { O1, O3 } = results;
          // The phone has its rows, and most of them are doubtful.
          const again = O1?.ok && O3?.error === "BAD_READING";
          const hasFailed = crops.some(({ page }) => !page);
          if (!again && !hasFailed) return null;
          const others = { ...results };
          if (again) delete others.O3;
          if (!hasFailed) return { results: others };
          delete others.O2;
          const read = crops.filter(({ page }) => page);
          return {
            results: others,
            // If the other half of it was read, only this half is still to come.
            crops: read.map((crop) => ({
              ...crop,
              left: crops.flatMap(({ want, page, ids, left = [] }) =>
                want === crop.want ? [...(page ? [] : ids), ...left] : [],
              ),
            })),
          };
        }),
      });
      const looks = view()!.bill.looks ?? [];
      return { looks: looks.filter(({ state }) => state !== "failed") };
    },

    /** The family does not want to wait for what is not read yet. */
    async leaveRest() {
      const { bill, pages } = view()!;
      show({
        now: null,
        pages: await change(pages, (page, i) =>
          isFinished(bill, page, i + 1)
            ? null
            : { leftOut: "stopped", running: null },
        ),
      });
    },

    /** And later they do. */
    async takeRest() {
      show({
        pages: await change(view()!.pages, ({ leftOut }) =>
          leftOut === "stopped" ? { leftOut: null } : null,
        ),
      });
    },

    /** "Keep it", for a page that has nothing to check. */
    async keepAnyway(index: number) {
      show({
        pages: await change(view()!.pages, (_, i) =>
          i === index ? { keptAnyway: true } : null,
        ),
      });
    },

    async leaveOut(number: number) {
      show({
        pages: await change(view()!.pages, (_, i) =>
          i === number - 1 ? { leftOut: "family" } : null,
        ),
      });
    },
  };
}
