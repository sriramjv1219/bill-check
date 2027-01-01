import {
  isCounted,
  canCheck,
  statusOf,
  afterRemoving,
  withPlace,
  inBill,
  marksFor,
  renumbered,
  stayProblem,
  type PageRecord,
  type Reply,
  type Items,
  type Stay,
  type BillRecord,
  type OwnLetter,
  type LineEdit,
  type Mark,
  marksWithoutPage,
  withEdit,
  countsAreOn,
} from "@bill-check/core";
import type { CountStage } from "@bill-check/core/record-counts";
import {
  addFiles,
  type Ask,
  type Chosen,
  type Opener,
  type Refused,
} from "./adding";
import {
  change,
  firstProblem,
  noAnswers,
  type Answers,
  type Moment,
  type Problem,
} from "./answers";
import { eraseAfter, judge, warnAfter } from "./idle";
import { createLane } from "./lane";
import { loadPageRules } from "./load-items";
import type { Phone } from "../readers/phone";
import {
  pagesOf,
  billFiles,
  createReading,
  hardPages,
  isAnyRead,
  originalOf,
  type ReadingView,
} from "./reading";
import {
  isAfterUpload,
  isPaperScreen,
  type PaperScreen,
  readPages,
  readSaved,
  toSave,
  type Saved,
  type SavedScreen,
} from "./saved";
import type { CopyLeft, Leaving, Tab, Why } from "./tab";
import { Updated } from "./updated";
import { Gone, type BillFile, type Bytes, type Vault } from "./vault";
import { createWork } from "./work";

// One check, from the notice to the end. It is kept outside React, so drawing a screen twice changes nothing.

export type State = {
  /** "opening" shows only the app's name, until the right screen is known. */
  screen: "opening" | "declined" | "ended" | SavedScreen;
  answers: Answers;
  /**
   * Why the family is still on this screen: a missing answer, a browser that cannot lock the check, one
   * that could not erase it, or an answer that could not be saved.
   * A new object each time, so each press moves to the field again.
   */
  problem: { field: Problem | "lock" | "erase" | "failed" } | null;
  /** Said once above a fresh Start or Consent: what happened to the check before. */
  notice:
    "erased" | "checkErased" | "notErased" | "notOpened" | "closed" | null;
  /** The photos and PDFs added so far, in order. */
  files: BillFile[];
  /** What was read so far, from "Read my bill" on. */
  reading: ReadingView | null;
  /** The bill is being read, or its doubtful rows are, also in the moment between two steps. */
  busy: boolean;
  /** The list that names the items of a bill. It is loaded only when a bill is read. */
  items: Items | null;
  /** The family is changing the hospital or the dates. */
  correcting: boolean;
  /** Files are being opened, locked and saved. No more can be chosen until that is done. */
  adding: boolean;
  /** The files that could not be added the last time, and why. */
  refused: Refused[];
  /**
   * The PDF that needs a password. "wrong" is true after one that did not open it, and "trying" while one is
   * tried. The password itself is never here. A new object each time it is asked.
   */
  asking: { name: string; wrong: boolean; trying: boolean } | null;
  /** A part of the app is gone, because a newer version was published. Only a reload helps. */
  updated: boolean;
  /** The check will be erased in 5 minutes if nothing happens. */
  warning: boolean;
  /** Why the session ended, for the ended screen. */
  ended: Exclude<Why, "discarded">;
  /** F7 S83.2: for "Finished". */
  copy?: CopyLeft;
};

export const opening: State = {
  screen: "opening",
  answers: noAnswers,
  problem: null,
  notice: null,
  files: [],
  reading: null,
  busy: false,
  items: null,
  correcting: false,
  adding: false,
  refused: [],
  asking: null,
  updated: false,
  warning: false,
  ended: "idle",
};

const fresh: State = { ...opening, screen: "consent" };

/** What a check needs from the browser. */
export type Browser = {
  tab: Tab;
  opener: Opener;
  phone: Phone;
  loadItems: () => Promise<Items>;
  /** Opens an address with a full page load, so nothing of the check stays in memory or behind Back. */
  go: (address: string) => void;
  /** The address of this page, without the website's name. */
  path: () => string;
  now: () => number;
  wait: (milliseconds: number) => Promise<unknown>;
  /**
   * The number of this tab's check, kept with the page's place in the browser's history. If a phone closes the
   * tab and brings it back without its key, this still says which check was lost. It opens nothing.
   */
  trail: { read: () => string | null; write: (id: string | null) => void };
  /** Tells the other tabs that everything is being erased. */
  tellOthers: (why: Why) => void;
  /** F7: switches the anonymous counts on, for their tests. The setting decides otherwise. */
  countsOn?: boolean;
};

/** Erasing takes a moment. If it takes longer than this, it is stuck. */
const eraseLimit = 5000;
/** The same for saving. Opening may take longer, because giving up loses the check. */
const saveLimit = 5000;
const openLimit = 10_000;
/** A file can be 25 MB, and a cheap phone is slow to write that. */
const fileLimit = 30_000;
/** The item list is small, and is usually there long before. */
const itemsLimit = 15_000;
/** A phone that slept does not run its timers in time, so the clock is read again at least this often. */
const lookEvery = 10_000;
/** While the family scrolls or types, the saved check is told at most this often. */
const touchEvery = 1000;

export function createCheck(vault: Vault, browser: Browser) {
  const {
    tab,
    opener,
    phone,
    loadItems,
    go,
    path,
    now,
    wait,
    trail,
    tellOthers,
  } = browser;
  const work = createWork(() => {
    if (look()) used();
  });
  let state = opening;
  let started = false;
  // Another page will open, or has opened. Nothing works on this one any more.
  let left = false;
  // Whether this tab has a saved check. From then on, answers are changed instead of started again.
  let begun = false;
  // Goes up when the family leaves a check, so an answer that comes later cannot change the screen.
  let visit = 0;
  let saving = false;
  let timing = false;
  let touched = 0;
  const lane = createLane(wait);
  // What the phone holds now, as far as the family has been told.
  let kept: Saved | null = null;
  // A tap is being saved, before reading goes on. A second tap would write over it.
  let changing = false;
  // Files that are being erased. Until they are, the bill would still be read with them.
  let removing = 0;
  // Gives the password to the job that asked for it.
  let answerPassword: ((password: string | null) => void) | undefined;
  // The one that opened the PDF that is being added. It is never saved.
  let lastPassword: string | null = null;
  const listeners = new Set<() => void>();

  const set = (changes: Partial<State>) => {
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  };

  /**
   * Saves what was saved last once more, after a save that was given up. It is read only when its turn comes, so a
   * newer save that was waiting meanwhile is not replaced by an older one.
   */
  const putBack = () =>
    void lane
      .run(async (signal) => {
        if (kept) await vault.save(kept, signal);
      }, saveLimit)
      .catch(() => {});

  /** Saves a check. If that takes too long it is cancelled, and what was saved before stays. */
  const keep = (saved: Saved, save: Vault["save"] = vault.save) =>
    lane.run(
      async (signal) => {
        await save(saved, signal);
        if (!signal.aborted) kept = saved;
      },
      saveLimit,
      {
        // It could not be cancelled any more, although the family was told that it failed.
        undo: putBack,
      },
    );

  /**
   * Notes something about the bill without saying which screen is open, so that it never puts back a screen that the
   * family is just leaving. It is merged into what was saved last, when its turn comes.
   */
  const keepInBill = (changes: Partial<BillRecord>) =>
    lane.run(
      async (signal) => {
        if (!kept?.bill) return;
        const next = { ...kept, bill: { ...kept.bill, ...changes } };
        await vault.save(next, signal);
        if (!signal.aborted) kept = next;
      },
      saveLimit,
      { undo: putBack },
    );

  const reading = createReading({
    vault,
    phone,
    work,
    files: () => state.files,
    view: () => state.reading,
    show: (changes) => {
      if (state.reading) set({ reading: { ...state.reading, ...changes } });
    },
    keepPage: (page) =>
      lane.run((signal) => vault.savePage(page, signal), saveLimit),
    keepBill: (bill) => {
      const { screen, answers } = state;
      return keep(toSave({ screen: screen as SavedScreen, answers, bill }));
    },
    ask: (name, wrong) => askPassword(name, wrong),
    items: async () => {
      await getItems();
      return state.items!;
    },
    opened: () => {
      if (state.asking) set({ asking: null });
    },
  });

  /** Returns whether erasing is known to have worked. */
  const erased = (erase: () => Promise<void>) =>
    lane.run(erase, eraseLimit, { keepGoing: true }).then(
      () => true,
      () => false,
    );

  /** Another tab may have begun a newer check since. Then only this one was erased. */
  const sayErased = async () => {
    const more = lane.run(vault.anyLeft, saveLimit).catch(() => true);
    return (await more) ? "checkErased" : "erased";
  };

  /** For a saved check that is damaged. The family has to start again, and is told why. */
  const startAgain = async (): Promise<State> => ({
    ...fresh,
    notice: (await erased(vault.erase)) ? "notOpened" : "notErased",
  });

  /**
   * For a saved check that is not there at all. Something else erased it, most likely a discard in another tab
   * that this one did not hear of. Start says so.
   */
  const foundErased = async () => {
    const mine = visit;
    // What is left has to go before anyone is told that it was erased.
    const done = await erased(vault.erase);
    if (mine !== visit) return;
    if (!done) return set({ ...fresh, notice: "notErased" });
    if (path() === "/") {
      const notice = await sayErased();
      if (mine === visit) set({ ...fresh, notice });
      return;
    }
    left = true;
    tab.leave({ why: "discarded", done: true });
    go("/");
  };

  /** For a tab without a key. If its check is still there, the phone closed the page, and the family is told. */
  const findLost = async (id: string): Promise<State> => {
    let notice: State["notice"] = null;
    try {
      const files = await lane.run(() => vault.eraseLost(id), openLimit);
      if (files !== null) notice = files ? "closed" : "notOpened";
      trail.write(null);
    } catch {
      // Nothing can be read without the key, and the next page tries again.
    }
    return { ...fresh, notice };
  };

  /** Erases for every tab. With a time, it leaves checks that were begun after it alone: see Leaving. */
  const eraseFor = (until?: number, id?: string) =>
    erased(
      until === undefined ? vault.eraseAll : () => vault.eraseUntil(until, id),
    );

  /**
   * Tries again what leave() could not finish. The other tabs were told the first time, and telling them
   * again would end a check that was begun since then.
   */
  const eraseAgain = ({ until, id }: Leaving & { done: false }) =>
    eraseFor(until, id);

  /** F7 S83.2: what "Finished" has to say about a copy of this check. */
  const copyLeft = (): CopyLeft | undefined =>
    state.reading?.bill.copy?.state === "saved" ? "saved" : undefined;

  /**
   * Leaves the check for good. Work stops and the key is forgotten at once. Then everything is erased, for
   * every tab, and a full page load clears the memory. The next page says what happened: see start().
   * "heardAt" is set if another tab began it, at that time. That tab erases everything. This one erases only
   * the checks begun up to then, because it may hear of it late, when the family has a newer check.
   */
  const leave = async (why: Why, heardAt?: number, copy?: CopyLeft) => {
    if (left) return;
    left = true;
    visit++;
    begun = false;
    work.stop();
    lane.cancel();
    const unfinished = {
      why,
      done: false as const,
      until: heardAt ?? now(),
      id: tab.read()?.id,
      ...(copy && { copy }),
    };
    vault.forget();
    tab.leave(unfinished);
    set(opening);
    if (heardAt === undefined) tellOthers(why);
    const done = await eraseFor(heardAt);
    tab.leave(done ? { why, done, ...(copy && { copy }) } : unfinished);
    go(done && why !== "discarded" ? "/check" : "/");
  };

  /** Reads the clock. It warns or erases if it is time to. Returns whether the check can still be used. */
  const look = () => {
    if (!begun) return false;
    const time = now();
    // Without a note, such as after the family clears the browser's data, nobody can tell how long it was.
    const lastUsed = vault.lastUsed() ?? Infinity;
    const verdict = judge(lastUsed, time);
    if (verdict === "idle" || verdict === "clock") {
      void leave(verdict);
      return false;
    }
    const warning = verdict === "warn";
    if (warning !== state.warning) set({ warning });
    if (!timing) {
      timing = true;
      const next = lastUsed + (warning ? eraseAfter : warnAfter) - time;
      void wait(Math.min(next, lookEvery)).then(() => {
        timing = false;
        look();
      });
    }
    return true;
  };

  /** The check is being used, so the 30 minutes start again. */
  const used = () => {
    vault.use();
    if (now() - touched >= touchEvery) {
      touched = now();
      // If this fails, the note in this tab is still right.
      void lane.run(vault.touch, saveLimit).catch(() => {});
    }
    if (state.warning) look();
  };

  /** Finishes what leave() began on the page before, and says it. */
  const arrive = async (leaving: Leaving) => {
    const { why, shown, copy } = leaving;
    const mine = visit;
    if (!leaving.done && !(await eraseAgain(leaving))) {
      if (mine === visit) set({ ...fresh, notice: "notErased" });
      return; // the note stays, so the next page tries again
    }
    if (mine !== visit) return;
    if (why !== "discarded" && !shown) {
      const here = path() === "/check";
      tab.leave({ why, done: true, shown: here, ...(copy && { copy }) });
      if (here) set({ ...fresh, screen: "ended", ended: why, copy });
      else go("/check");
      return;
    }
    tab.leave(null);
    if (why !== "discarded") {
      if (path() === "/check") go("/");
      else set(fresh);
      return;
    }
    const notice = await sayErased();
    if (mine === visit) set({ ...fresh, notice });
  };

  /** Brings back this tab's check, if it is not too old. */
  const comeBack = async (lastUsed: number) => {
    const verdict = judge(lastUsed, now());
    if (verdict === "idle" || verdict === "clock") return leave(verdict);
    vault.use();
    const mine = visit;
    let next: State;
    let open = false;
    try {
      const found = await lane.run(vault.open, openLimit);
      if (mine !== visit) return;
      if (found === null) return await foundErased();
      const saved = readSaved(found);
      if (!saved) throw new Error("the saved check is damaged");
      // The check is open. A phone too full to note the time is no reason to lose it.
      await lane.run(vault.touch, saveLimit).catch((error) => {
        if (error instanceof Gone) throw error;
      });
      const files = await lane.run(vault.files, openLimit);
      const { screen, answers, bill } = saved;
      next = { ...fresh, screen, answers, files };
      if (bill) {
        const pages = readPages(await lane.run(vault.readPages, openLimit));
        if (!pages) throw new Error("a saved page is damaged");
        kept = saved; // coming back can save the bill again
        state = next; // the pages are put in the order of these files
        next = { ...next, reading: await reading.comeBack(bill, pages) };
      }
      open = true;
      kept ??= saved;
      trail.write(tab.read()?.id ?? null);
    } catch (error) {
      if (mine !== visit) return;
      if (error instanceof Gone) return await foundErased();
      next = await startAgain();
    }
    if (mine !== visit) return;
    begun = open;
    if (open) opener.prepare();
    set(next);
    // On an earlier screen, only "Read my bill" starts it.
    if (look() && next.reading && isAfterUpload(next.screen)) void read();
  };

  /** Saves the answers, then opens the next screen. If saving fails, the family stays and is told. */
  const saveAndOpen = async (
    screen: SavedScreen,
    answers: Answers,
    save: Vault["save"],
    field: "lock" | "failed",
    changed: Pick<Partial<State>, "reading"> = {},
  ) => {
    const mine = visit;
    saving = true;
    vault.use();
    set({ problem: null });
    let changes: Partial<State> = {};
    let open = begun;
    try {
      const bill = (changed.reading ?? state.reading)?.bill ?? null;
      await keep(toSave({ screen, answers, bill }), save);
      if (!open) opener.prepare();
      open = true;
      trail.write(tab.read()?.id ?? null);
      changes = { screen, answers, notice: null, ...changed };
    } catch (error) {
      if (error instanceof Gone && mine === visit) {
        begun = open = false;
        await foundErased(); // it says what happened by itself
      } else changes = { problem: { field } };
    }
    saving = false;
    if (mine !== visit) return; // the family left this check meanwhile
    begun = open;
    set(changes);
    look();
  };

  /** The saved check turned out to be gone. Nothing else is saved while the family is told. */
  const reportGone = async () => {
    begun = false;
    saving = true;
    await foundErased();
    saving = false;
  };

  /** Saves a change on Consent, once there is a check. Otherwise a reload would bring the old answer back. */
  const saveChange = async (answers: Answers) => {
    const mine = visit;
    try {
      const bill = state.reading?.bill ?? null;
      await keep(toSave({ screen: "consent", answers, bill }));
    } catch (error) {
      // Not if the family has left, changed something again, or gone on. That is saved and checked by itself.
      if (mine !== visit || saving || state.answers !== answers) return;
      if (!(error instanceof Gone))
        return set({ problem: { field: "failed" } });
      await reportGone();
    }
  };

  const askPassword: Ask = (name, wrong) => {
    set({ asking: { name, wrong, trying: false } });
    return new Promise((done) => (answerPassword = done));
  };

  /** Opens the screen that fits what was read. A result that is already open stays, and only changes. */
  const showResult = async () => {
    const view = state.reading!;
    // F6: after a reload on a screen of the papers, the family stays there.
    if (state.screen === "first_look" || isPaperScreen(state.screen)) return;
    const screen = hardPages(view).length
      ? "unreadable"
      : isAnyRead(view)
        ? "first_look"
        : "nothing_read";
    await saveAndOpen(screen, state.answers, vault.save, "failed");
  };

  /** Puts another choice of pages into the bill: without the removed ones, in the new order. */
  const arrange = async (
    changes: Pick<BillRecord, "removed" | "order" | "answers">,
  ) => {
    const view = state.reading!;
    const next = { ...view.bill, ...changes };
    const pages = inBill(view.pages, next);
    const own = renumbered(next, pages);
    const bill = {
      ...own.bill,
      ...(next.marks && { marks: marksFor(next.marks, view.pages, pages) }),
      ...(next.ratings && {
        ratings: marksFor(next.ratings, view.pages, pages),
      }),
    };
    const { screen, answers } = state;
    await keep(toSave({ screen: screen as SavedScreen, answers, bill }));
    set({ reading: { ...state.reading!, bill, pages: own.pages } });
  };

  /** An answer took out every page, or all that are left charge nothing. */
  const hasNoBillPage = ({ bill, pages }: ReadingView) =>
    !!(bill.removed?.length || pages.some(({ keptAnyway }) => keptAnyway)) &&
    pages.every(({ keptAnyway }) => keptAnyway);

  /**
   * F4 S55.2, S59: sorts the pages where they show their order, then opens the first question that is still open, or
   * else the result.
   */
  const showPages = async () => {
    const { bill, pages } = state.reading!;
    const order = pageRules!.orderFound(bill, pages, state.items!);
    if (order) await arrange({ order });
    const view = state.reading!;
    // F6: the papers, and the request letter from a summary bill, stay open.
    if (isPaperScreen(state.screen)) return;
    if (!pageRules!.openQuestion(view.bill, view.pages, state.items!)) {
      // F4 S55.9: no page of the bill is left, only none or ones that charge nothing.
      if (hasNoBillPage(view))
        return saveAndOpen("upload", state.answers, vault.save, "failed");
      return showResult();
    }
    await saveAndOpen("page_question", state.answers, vault.save, "failed");
  };

  /** Loaded with the item list, so it is here wherever the items are. */
  let pageRules: typeof import("@bill-check/core/pages") | undefined;

  /** Without its item list, the result would put some lines in other groups. So it is waited for. */
  const getItems = async () => {
    if (state.items) return;
    const late = wait(itemsLimit).then(() => null);
    // F4: the rules for the pages come with it. Every page of the app holds this file, and they are not needed there.
    const both = Promise.all([loadItems(), loadPageRules()]);
    const [items, rules] = (await Promise.race([both, late])) ?? [];
    if (!items) throw new Error("the item list did not load");
    pageRules = rules;
    set({ items });
  };

  /** The screen that a letter was opened from, and that is behind all papers of this bill. */
  const behindLetter = (view: ReadingView, items: Items | null) => {
    if (!isAnyRead(view)) return "nothing_read" as const;
    if (items && pageRules!.openQuestion(view.bill, view.pages, items))
      return "page_question" as const;
    // F6 Q8: a bill that cannot be checked has only the request, which its first look offers.
    const counted = view.pages.filter((page, i) =>
      isCounted(view.bill, page, i + 1),
    );
    return canCheck(counted) ? ("papers" as const) : ("first_look" as const);
  };

  /**
   * F7 S84: counts this stage of the bill, once. It is noted on the phone before it is sent. Nothing waits for it,
   * and nothing is said if it fails.
   */
  const count = (stage: CountStage) => {
    const { reading: view, items } = state;
    if (!(browser.countsOn ?? countsAreOn) || left || !view || !items) return;
    if (view.bill.counted?.includes(stage)) return;
    const bill = {
      ...view.bill,
      counted: [...(view.bill.counted ?? []), stage],
    };
    set({ reading: { ...view, bill } });
    const mine = visit;
    const send = async () => {
      await keepInBill({ counted: bill.counted });
      // Loaded only when something is counted, which is never while the counts are off.
      const [{ countsOf }, { sendCounts }] = await Promise.all([
        import("@bill-check/core/record-counts"),
        import("./saving"),
      ]);
      if (mine !== visit || left) return;
      await sendCounts(
        bill.token,
        stage,
        countsOf(stage, bill, view.pages, items),
      );
    };
    void send().catch(() => {});
  };

  /** Has the doubtful parts looked at once more, while the family sees the first look. */
  const lookAgain = async () => {
    const mine = visit;
    const outcome = await reading.run(undefined, "looks");
    if (mine === visit && !left && outcome !== null)
      set({ reading: { ...state.reading!, now: null } });
  };

  /** Reads what is left of the bill, then shows the result. */
  const read = async (byItself = false) => {
    if (reading.isRunning() || !state.reading) return;
    const mine = visit;
    set({ problem: null, busy: true });
    // A result that is open already can be shown while the rest is read. If this fails, it is tried again below.
    getItems().catch(() => {});
    try {
      const outcome = await reading.run({ byItself });
      if (mine !== visit || left || outcome === null) return;
      set({ asking: null });
      // Otherwise the family is asked something, on the screen that shows the reading.
      if (outcome !== "done") {
        if (state.screen === "first_look" && state.reading.now)
          await saveAndOpen("reading", state.answers, vault.save, "failed");
        return;
      }
      await getItems();
      if (mine !== visit || left) return;
      set({ reading: { ...state.reading!, now: null } });
      count("read");
      await showPages();
      // A family that went on to the bill check is not taken back by itself.
      if (
        mine === visit &&
        !left &&
        state.screen === "first_look" &&
        !state.reading!.bill.firstLookLeft
      )
        await lookAgain();
      // Not while a question about the pages is open: the looks come after its answer.
      if (mine === visit && !left && state.screen !== "page_question")
        count("looked_again");
    } catch (error) {
      if (mine !== visit || left) return;
      set({ asking: null, reading: { ...state.reading!, now: null } });
      if (error instanceof Gone) await reportGone();
      else if (error instanceof Updated) set({ updated: true });
      else set({ problem: { field: "failed" } });
    } finally {
      if (mine === visit && !left) set({ busy: false });
    }
  };

  /** Changes something about the reading, then goes on with it. */
  const readAfter = async (
    change: () => Promise<unknown> | void,
    byItself = false,
  ) => {
    if (saving || changing || left || reading.isRunning() || !state.reading)
      return;
    const mine = visit;
    changing = true;
    try {
      await change();
    } catch (error) {
      if (mine !== visit || left) return;
      if (error instanceof Gone) return await reportGone();
      return set({ problem: { field: "failed" } });
    } finally {
      changing = false;
    }
    if (mine === visit) await read(byItself);
  };

  const changeBill = async (changes: Partial<ReadingView["bill"]>) => {
    const bill = { ...state.reading!.bill, ...changes };
    const { screen, answers } = state;
    await keep(toSave({ screen: screen as SavedScreen, answers, bill }));
    set({ reading: { ...state.reading!, bill } });
  };

  /** Locks and saves one file, then shows it. */
  const addFile = async (about: Omit<BillFile, "place">, original: Bytes) => {
    const mine = visit;
    let place: number | undefined;
    const added = await lane.run(
      async (signal) => (place = await vault.addFile(about, original, signal)),
      fileLimit,
      {
        // The family was told that it failed.
        undo: () => {
          if (place !== undefined) void vault.removeFile(place).catch(() => {});
        },
      },
    );
    if (mine !== visit) return;
    set({ files: [...state.files, { ...about, place: added }] });
    // It is asked for once, unless the page is loaded again.
    if (about.password && lastPassword !== null)
      reading.notePassword(added, lastPassword);
    lastPassword = null;
  };

  // The message of a save of this kind that failed. It goes once one works.
  let unsaved: State["problem"] = null;

  /** Changes something that no reading depends on, and shows it before it is saved. */
  const keepQuietly = async (
    changes: Partial<BillRecord>,
    view: ReadingView,
    screen: State["screen"],
    answers: Answers,
    write = (bill: BillRecord) =>
      keep(toSave({ screen: screen as SavedScreen, answers, bill })),
  ) => {
    const mine = visit;
    const bill = { ...view.bill, ...changes };
    set({ reading: { ...view, bill } });
    try {
      await write(bill);
      if (mine === visit && unsaved && state.problem === unsaved)
        set({ problem: null });
    } catch (error) {
      if (mine !== visit || left) return;
      if (error instanceof Gone) return await reportGone();
      unsaved = { field: "failed" };
      set({ problem: unsaved });
    }
  };

  /** Changes what the family set on the result, while it is open and nothing is being read. */
  const keepOnResult = async (
    changes: (bill: BillRecord) => Partial<BillRecord>,
  ) => {
    const { screen, reading: view } = state;
    const onResult = screen === "first_look" || screen === "choose";
    if (saving || changing || left || !onResult || view?.now) return false;
    const mine = visit;
    saving = true;
    // A message about the reading stays, with its "Try again".
    try {
      await changeBill(changes(view!.bill));
      if (unsaved && state.problem === unsaved) set({ problem: null });
      return true;
    } catch (error) {
      if (mine !== visit || left) return false;
      if (error instanceof Gone) await reportGone();
      // A message about the reading is not replaced, so that it is not cleared with this one.
      else if (!state.problem || state.problem === unsaved) {
        unsaved = { field: "failed" };
        set({ problem: unsaved });
      }
      return false;
    } finally {
      saving = false;
    }
  };

  /** Adds files, and says which were refused. With "instead", a photo takes the place of a page. */
  const add = async (chosen: Chosen[], instead?: BillFile["instead"]) => {
    const mine = visit;
    set({ adding: true, refused: [], problem: null });
    const changes: Partial<State> = { adding: false, asking: null };
    // F4 S64: pages that come to a bill that was read.
    const later = !instead && !!state.reading && isAnyRead(state.reading);
    // Filled while files are added, so it is complete also when adding stops with an error.
    const refused: Refused[] = [];
    changes.refused = refused;
    try {
      await work.run((signal, progress) =>
        addFiles(
          chosen,
          {
            opener,
            wait,
            files: () => (instead ? [] : billFiles(state.files)),
            save: (about, original) =>
              addFile(
                {
                  ...about,
                  ...(instead && { instead }),
                  ...(later && { later }),
                },
                original,
              ),
            ask: async (name, wrong) =>
              (lastPassword = await askPassword(name, wrong)),
            photosOnly: !!instead,
          },
          signal,
          () => {
            if (state.asking) set({ asking: null });
            progress();
          },
          refused,
        ),
      );
    } catch (error) {
      if (mine !== visit || left) return;
      if (error instanceof Gone) return await reportGone();
      // The files that were not added are named in "refused", with what happened.
      if (error instanceof Updated) changes.updated = true;
    }
    if (mine === visit) set(changes);
  };

  const removeFiles = async (gone: BillFile[]) => {
    const mine = visit;
    // Each one leaves the list at once, because the next can fail.
    for (const file of gone) {
      await lane.run(() => vault.removeFile(file.place), saveLimit);
      if (mine !== visit) return;
      set({ files: state.files.filter((one) => one !== file) });
    }
  };

  /** "Read my bill". Pages that were read before are not read again. */
  const readAll = async () => {
    if (saving || removing || left || !begun || state.adding) return;
    if (!state.files.length) return;
    const mine = visit;
    // F4 S64.3: the result of the pages that were read stays on the screen while the new ones are read.
    const had = !!state.reading && isAnyRead(state.reading);
    let view: ReadingView;
    saving = true; // a second tap, or a page that is removed now, would not fit what is being saved
    try {
      view = await reading.begin({ takeRest: true });
    } catch (error) {
      if (mine !== visit || left) return;
      if (error instanceof Gone) return await reportGone();
      return set({ problem: { field: "failed" } });
    } finally {
      saving = false;
    }
    if (mine !== visit || left) return;
    const screen = had ? "first_look" : "reading";
    await saveAndOpen(screen, state.answers, vault.save, "failed", {
      reading: view,
    });
    if (mine === visit && state.screen === screen) await read();
  };

  return {
    /** Downloads, reading and requests. They stop when the family leaves. */
    work,

    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /**
     * Runs once when a page has loaded. Until it is done, only the app's name is shown, so no wrong screen
     * appears for a moment.
     */
    async start() {
      if (started) return;
      started = true;
      const leaving = tab.leaving();
      const lastUsed = vault.lastUsed();
      const lost = trail.read();
      // Before old checks are erased, because the lost one can be old too, and the family has to be told.
      const found =
        !leaving && lastUsed === null && lost ? findLost(lost) : null;
      // What is left here has no key any more. If this fails, the next page tries again.
      void erased(vault.eraseOld);
      if (leaving) await arrive(leaving);
      else if (lastUsed !== null) await comeBack(lastUsed);
      else if (found) {
        const mine = visit;
        const next = await found;
        if (mine === visit) set(next);
      } else set(fresh);
    },

    /** "Check a bill", or "Read the notice again". An unfinished check stays as it is. */
    begin() {
      if (state.screen === "declined" || state.screen === "ended") set(fresh);
      else if (state.notice !== "notOpened") set({ notice: null });
    },

    answer(changes: Partial<Answers>) {
      if (saving || left) return;
      const answers = change(state.answers, changes);
      const solved = firstProblem(answers) !== state.problem?.field;
      set({ answers, problem: solved ? null : state.problem });
      if (begun) void saveChange(answers);
    },

    /** Nothing is saved before this. Moment opens only once the answers are locked on the phone. */
    async agree() {
      if (saving || left) return;
      const { answers } = state;
      const field = firstProblem(answers);
      if (field) return set({ problem: { field } });
      if (begun) return saveAndOpen("moment", answers, vault.save, "failed");
      // A note about the check before would otherwise end this new one at the next reload.
      const leaving = tab.leaving();
      if (leaving && !leaving.done) {
        const mine = visit;
        saving = true;
        set({ problem: null });
        const done = await eraseAgain(leaving);
        saving = false;
        if (mine !== visit) return;
        if (!done) return set({ problem: { field: "erase" } });
      }
      tab.leave(null);
      await saveAndOpen("moment", answers, vault.begin, "lock");
    },

    /** Where things are with the bill. */
    async choose(moment: Moment) {
      if (saving || left) return;
      const answers = { ...state.answers, moment };
      await saveAndOpen("upload", answers, vault.save, "failed");
    },

    /** Adds photos and PDFs, in this order. What was added stays, whatever happens to the next one. */
    async addFiles(chosen: Chosen[]) {
      if (saving || left || !begun || state.adding || !chosen.length) return;
      const mine = visit;
      await add(chosen);
      if (mine === visit && !left && begun) void reading.prepare();
    },

    /** "Read my bill". */
    read: () => readAll(),

    /** "Try again", after AI or the phone could not go on. */
    tryAgain: () =>
      readAfter(async () => {
        const looks = await reading.forgetFailed();
        const { deviceUnfit } = state.reading!.bill;
        // A download that failed can work now. What this phone lacks does not change.
        const again = deviceUnfit === "load_failed";
        return changeBill({
          ...looks,
          firstLookLeft: false,
          noHelp: null,
          deviceUnfit: again ? null : deviceUnfit,
        });
      }),

    /** The connection is back. */
    online() {
      if (state.reading?.now?.stage === "signal")
        void readAfter(() => {}, true);
    },

    /** "Continue without it", while pages wait for a signal. */
    skipSignal: () =>
      readAfter(() =>
        changeBill({ noHelp: { code: "BUSY", from: null, all: true } }),
      ),

    /** "Download and read", or "Continue without it". */
    chooseDownload: (agreed: boolean) =>
      readAfter(() =>
        changeBill(
          agreed
            ? { download: "agreed", deviceUnfit: null }
            : { download: "declined" },
        ),
      ),

    /** "Stop and see what we have". */
    async stopReading() {
      if (left || !reading.isRunning()) return;
      const mine = visit;
      work.stop();
      try {
        await reading.leaveRest();
        await getItems();
      } catch (error) {
        if (mine !== visit || left) return;
        if (error instanceof Gone) return await reportGone();
        if (error instanceof Updated) return set({ updated: true });
        return set({ problem: { field: "failed" } });
      }
      if (mine !== visit || left) return;
      set({ reading: { ...state.reading!, now: null } });
      await showPages();
      if (mine !== visit || left) return;
      count("read");
      if (state.screen !== "page_question") count("looked_again");
    },

    /** "Read the remaining pages". */
    readRest: () =>
      readAfter(async () => {
        await reading.takeRest();
        // Their doubtful rows are looked at again too.
        await changeBill({ firstLookLeft: false });
      }),

    /** F4: the answer to the open question about the pages. The bill is then read on. */
    answerPages: (reply: Reply) =>
      readAfter(async () => {
        const { bill, pages } = state.reading!;
        const items = state.items!;
        const question = pageRules!.openQuestion(bill, pages, items);
        if (question?.ask !== reply.ask) return;
        const answered = pageRules!.replyTo(
          bill,
          pages,
          items,
          question,
          reply,
        );
        const kept = (page: PageRecord) =>
          page.file === answered.keep?.file && page.at === answered.keep.at;
        const index = pages.findIndex(kept);
        if (index >= 0) await reading.keepAnyway(index);
        await arrange(answered.bill);
      }),

    /** "Continue without page 4". The question comes again for the next page that is hard to read. */
    continueWithout: (page: number) => readAfter(() => reading.leaveOut(page)),

    /** A clearer photo of one page. Only that page is read, and the result stays meanwhile. */
    async retake(page: number, chosen: Chosen[]) {
      if (saving || left || state.adding || reading.isRunning()) return;
      const { file, at } = originalOf(
        state.files,
        state.reading!.pages[page - 1]!,
      );
      const mine = visit;
      const before = state.files.filter(
        ({ instead }) => instead?.file === file && instead.at === at,
      );
      const count = state.files.length;
      const place = state.reading!.pages[page - 1]!;
      await add(chosen.slice(0, 1), { file, at });
      if (mine !== visit || left || !begun || state.files.length === count)
        return;
      await readAfter(async () => {
        // F4 S64.6: the order and the answers name the page by its file, which is now the new one.
        const { bill } = state.reading!;
        const to = { file: state.files.at(-1)!.place, at: 1 };
        set({
          reading: {
            ...state.reading!,
            bill: {
              ...bill,
              ...withPlace(bill, { file: place.file, at: place.at }, to),
            },
          },
        });
        const view = await reading.begin();
        const { marks, ratings } = view.bill;
        set({ reading: view });
        // Saved, so that a reload goes on with the first look too.
        await changeBill({
          ...(marks && { marks: marksWithoutPage(marks, page) }),
          ...(ratings && { ratings: marksWithoutPage(ratings, page) }),
        });
        // The newest photo of a page counts, so one that cannot be erased does no harm.
        await removeFiles(before).catch(() => {});
        if (state.screen !== "first_look")
          await saveAndOpen("reading", state.answers, vault.save, "failed");
      });
    },

    /** "See the bill check". The first look comes back only with a new reading. */
    async leaveFirstLook() {
      const { screen, reading: view, answers } = state;
      if (saving || changing || left || screen !== "first_look" || view?.now)
        return;
      const mine = visit;
      const next = { firstLookLeft: true };
      saving = true;
      try {
        await changeBill(next);
      } catch (error) {
        if (mine !== visit || left) return;
        if (error instanceof Gone) return await reportGone();
        // A phone that is full keeps nobody from the result. After a reload it only opens at the first look.
        set({ reading: { ...view!, bill: { ...view!.bill, ...next } } });
      } finally {
        saving = false;
      }
      // F4 S63.6: the looks have ended, and now it can be told whether every page has to be asked about.
      if (mine === visit && !left) {
        const { bill, pages } = state.reading!;
        if (pageRules!.openQuestion(bill, pages, state.items!))
          await saveAndOpen("page_question", answers, vault.save, "failed");
      }
    },

    /** "Change the hospital or dates". Not while the bill is read, because that saves the bill too. */
    beginCorrection() {
      const { screen, reading: view } = state;
      if (saving || changing || left || screen !== "first_look" || view?.now)
        return;
      set({ correcting: true, problem: null });
    },

    endCorrection() {
      if (!saving) set({ correcting: false, problem: null });
    },

    /** Keeps what the family changed. It stays on this phone, and counts before what was read. */
    async correct(typed: Stay, changed: Partial<Stay>) {
      if (saving || left || !state.correcting || stayProblem(typed)) return;
      const mine = visit;
      saving = true;
      let changes: Partial<State> = { correcting: false, problem: null };
      try {
        const before = state.reading!.bill.corrected;
        await changeBill({ corrected: { ...before, ...changed } });
      } catch (error) {
        if (mine !== visit || left) return;
        if (error instanceof Gone) return await reportGone();
        changes = { problem: { field: "failed" } };
      } finally {
        saving = false;
      }
      if (mine === visit) set(changes);
    },

    /** Sets one line right. It stays on this phone, and the checks run on it. False if it was not kept. */
    saveLine: (edit: LineEdit) =>
      keepOnResult(({ edits }) => ({ edits: withEdit(edits ?? [], edit) })),

    /** "Will ask" or "Not pursuing" for one point, or null to take the mark away. */
    mark: (keys: string[], mark: Mark | null) =>
      keepOnResult(({ marks }) => {
        const next = { ...marks };
        for (const key of keys)
          if (mark) next[key] = mark;
          else delete next[key];
        return { marks: next };
      }),

    /** F6: opens a screen of the papers. Not while a page is read, because the result can still change. */
    async openPaper(screen: PaperScreen) {
      const from = state.screen;
      const allowed =
        from === "first_look" ||
        from === "page_question" ||
        from === "nothing_read" ||
        isPaperScreen(from);
      if (saving || changing || left || !allowed || state.reading?.now) return;
      await saveAndOpen(screen, state.answers, vault.save, "failed");
      if (state.screen === "report") count("report");
    },

    /** F6 S70.2: "← Back" from a letter that was opened from a question, or when nothing was read. */
    async leaveLetter() {
      const { reading: view, items, answers } = state;
      if (saving || left || !view) return;
      await saveAndOpen(
        behindLetter(view, items),
        answers,
        vault.save,
        "failed",
      );
    },

    /** F6: "← Back" from the papers to the result. */
    async leavePapers() {
      if (saving || left) return;
      // A question about the pages that is still open is asked again, also if the papers were reached meanwhile.
      const { reading: view, items } = state;
      const asks = !!view && behindLetter(view, items) === "page_question";
      await saveAndOpen(
        asks ? "page_question" : "first_look",
        state.answers,
        vault.save,
        "failed",
      );
      // The item list did not load after a reload. The result needs it, so it is asked for again.
      if (!state.items) await readAfter(() => {});
    },

    /** Whether the bill check has been reached, so that there are papers to go to. */
    hasPapers: () =>
      !!state.reading && behindLetter(state.reading, state.items) === "papers",

    /** F6 S74.3: from the idle warning, which can be on any page. */
    async goToPapers() {
      if (!this.hasPapers()) return;
      await this.openPaper("papers");
      if (state.screen === "papers" && path() !== "/check") go("/check");
    },

    /**
     * F6 S71: keeps the family's own words, or with null forgets them. The screen changes at once, so that no letter
     * typed is lost while it is saved.
     */
    async saveLetter(kind: "query" | "item", own: OwnLetter | null) {
      const { reading: view, screen, answers } = state;
      if (left || !view || screen !== kind) return;
      const letters = { ...view.bill.letters };
      if (own) letters[kind] = own;
      else delete letters[kind];
      await keepQuietly({ letters }, view, screen, answers);
    },

    /** F6 S74.1: a paper was downloaded. */
    async noteDownload() {
      const { reading: view, screen, answers } = state;
      // Also if the family has gone back meanwhile: the file is saved.
      if (left || !view) return;
      if (!view.bill.downloaded)
        await keepQuietly({ downloaded: true }, view, screen, answers, () =>
          keepInBill({ downloaded: true }),
        );
      // A paper in the hand is a report opened, also if its screen was never shown.
      count("report");
    },

    /** F6 S74.2: "Finish and erase the bill". */
    finish() {
      return leave(
        state.answers.relationship === "passed"
          ? "finished_after_death"
          : "finished",
        undefined,
        copyLeft(),
      );
    },

    /** F7 S76: keeps an answer of "Before you go" on the phone. Nothing is sent. */
    async answerFeedback(
      changes: Pick<
        BillRecord,
        "ratings" | "usefulness" | "recommend" | "plan"
      >,
    ) {
      const { reading: view, screen, answers } = state;
      if (left || !view || screen !== "leaving") return;
      await keepQuietly(changes, view, screen, answers);
    },

    /**
     * F7 S78.2: keeps the code and what became of the copy. False if that could not be saved, so that nothing is
     * sent whose code would be lost.
     */
    async noteCopy(copy: BillRecord["copy"]) {
      if (left || !state.reading) return false;
      const mine = visit;
      // The server has this copy, so its code is shown, whatever becomes of the note on this phone.
      if (copy?.state === "saved") {
        const bill = { ...state.reading.bill, copy };
        set({ reading: { ...state.reading, bill } });
      }
      try {
        await changeBill({ copy });
        if (mine === visit && unsaved && state.problem === unsaved)
          set({ problem: null });
        return mine === visit;
      } catch (error) {
        if (mine !== visit || left) return false;
        if (error instanceof Gone) await reportGone();
        else {
          unsaved = { field: "failed" };
          set({ problem: unsaved });
        }
        return false;
      }
    },

    /** F7 S81: the copy of this code was deleted. */
    async forgetCopy(code: string) {
      // S78.5: noted as deleted, so that no second copy is offered for this check.
      if (state.reading?.bill.copy?.code === code)
        await this.noteCopy({ code, state: "deleted" });
    },

    /** F6 S72.1: a part of the app is gone from our site. */
    appUpdated: () => set({ updated: true }),

    /** "Add more pages". The result stays until the bill is read again. */
    async addMorePages() {
      const { screen, reading: view } = state;
      const from = screen === "first_look" || screen === "page_question";
      if (saving || changing || left || !from || view?.now) return;
      await saveAndOpen("upload", state.answers, vault.save, "failed");
    },

    /** The password of the PDF that is asked about, or null to go on without that file. */
    givePassword(password: string | null) {
      const { asking } = state;
      if (!asking || asking.trying) return;
      const trying = { ...asking, wrong: false, trying: true };
      set({ asking: password === null ? null : trying });
      answerPassword?.(password);
    },

    /** Opens the page again, with the newest version of the app. What is locked on the phone stays. */
    reload: () => go(path()),

    /** Erases one added file. */
    async removeFile(place: number) {
      if (saving || left) return;
      const mine = visit;
      set({ problem: null, refused: [] });
      removing++;
      try {
        // The photos that replaced one of its pages go too.
        const gone = state.files.filter(
          (file) => file.place === place || file.instead?.file === place,
        );
        await removeFiles(gone);
        // F4 S58.3: the pages of the file leave the bill that was read, too. A point of another file can stand
        // where a marked one stood.
        if (mine === visit && state.reading) {
          const { bill, pages } = state.reading;
          // Pages are only taken away here. Those that come back, or are not read yet, are seen to by the reading.
          const own = renumbered(
            bill,
            pages.filter((page) =>
              state.files.some((file) => file.place === page.file),
            ),
          );
          const without = afterRemoving(
            own.bill,
            gone.map((file) => file.place),
            own.pages.some(({ keptAnyway }) => !keptAnyway),
          );
          let next = { ...own, bill: { ...own.bill, ...without } };
          // A page that comes back is as it was read, and not read again.
          if (
            (without.removed?.length ?? 0) < (own.bill.removed?.length ?? 0)
          ) {
            const saved = readPages(await lane.run(vault.readPages, openLimit));
            if (mine !== visit || !saved) return;
            const known = [
              ...own.pages,
              ...saved.filter(
                (one) =>
                  !own.pages.some(
                    (page) => page.file === one.file && page.at === one.at,
                  ),
              ),
            ];
            const back = pagesOf(state.files, known, next.bill).filter((page) =>
              known.includes(page),
            );
            next = renumbered(next.bill, back);
          }
          set({ reading: { ...state.reading, ...next } });
          await changeBill({
            ...(bill.marks && { marks: {} }),
            ...(bill.ratings && { ratings: {} }),
          });
        }
      } catch {
        if (mine === visit) set({ problem: { field: "failed" } });
      } finally {
        removing--;
      }
    },

    /** "Back to my pages", after nothing could be read. */
    backToPages: () =>
      saving
        ? undefined
        : saveAndOpen("upload", state.answers, vault.save, "failed"),

    /** "← Back". Everything answered so far stays. */
    async back() {
      const { screen, answers } = state;
      if (saving || (screen !== "moment" && screen !== "upload")) return;
      // F4 S58.3: back from adding a page to a bill that was read, the question or the result is there again.
      if (screen === "upload" && state.reading && isAnyRead(state.reading)) {
        // After a reload on this screen the list is not there yet. Reading gets it, and says if it cannot.
        const mine = visit;
        await getItems().catch(() => {});
        // The family can have gone on, or left, while the list was on its way.
        if (mine !== visit || left || state.screen !== "upload") return;
        const { bill, pages } = state.reading!;
        // A page can be unread, or have come back, when a file was deleted or after a reload.
        const places = pagesOf(state.files, pages, bill);
        const isWhole =
          places.length === pages.length &&
          places.every((page, i) => statusOf(bill, page, i + 1) !== null);
        if (!isWhole) return readAll();
        // F4 S55.9: without a bill page there is no first look to go back to.
        if (hasNoBillPage(state.reading!))
          return saveAndOpen("moment", answers, vault.save, "failed");
        if (state.items && !pageRules!.openQuestion(bill, pages, state.items))
          return saveAndOpen("first_look", answers, vault.save, "failed");
        await saveAndOpen("reading", answers, vault.save, "failed");
        return read();
      }
      const previous = screen === "upload" ? "moment" : "consent";
      await saveAndOpen(previous, answers, vault.save, "failed");
    },

    /** "I do not agree". Every answer is forgotten, and this tab's check is erased if it was saved. */
    async decline() {
      if (left) return;
      const mine = ++visit;
      begun = false;
      work.stop();
      lane.cancel();
      // Declined says that nothing was kept, so it opens only when that is true, also for a check that was
      // discarded before but could not be erased.
      const leaving = tab.leaving();
      const unfinished = leaving && !leaving.done;
      const own = erased(vault.erase);
      const done = (!unfinished || (await eraseAgain(leaving))) && (await own);
      if (mine !== visit) return;
      if (done && unfinished) tab.leave(null);
      if (done) trail.write(null);
      set(
        done
          ? { ...fresh, screen: "declined" }
          : { ...fresh, problem: { field: "erase" } },
      );
    },

    /**
     * Something happened that could be the family: a tap, a key, scrolling, or coming back to this tab. The
     * clock is read first, so the first tap on a phone that slept too long finds the check erased.
     */
    noticed(byFamily: boolean) {
      if (look() && byFamily && !state.warning) used();
    },

    /** "Keep going", the only answer to the warning. */
    keepGoing() {
      if (look()) used();
    },

    /** "Discard everything", after the family has confirmed. */
    discard: () => leave("discarded"),

    /** The family opened another page. If the browser kept this one, it must not touch what came after. */
    close() {
      left = true;
      begun = false;
      work.stop();
    },

    /**
     * Another tab began to erase everything at this time. Answers that were not saved yet go only when the
     * family discards.
     */
    async heard(why: Why, at: number) {
      const open = begun || tab.read() !== null;
      const answered = state.answers !== noAnswers;
      if (open || (why === "discarded" && answered))
        await leave(why, at, copyLeft());
    },
  };
}

export type Check = ReturnType<typeof createCheck>;
