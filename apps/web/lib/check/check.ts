import {
  change,
  firstProblem,
  noAnswers,
  type Answers,
  type Moment,
  type Problem,
} from "./answers";
import type { Saved, SavedScreen } from "./saved";
import { Gone, type Vault } from "./vault";

// One check, from the notice to the end. It is kept outside React, so drawing a screen twice changes nothing.

export type State = {
  /** "opening" shows only the app's name, until the right screen is known. */
  screen: "opening" | "consent" | "declined" | "moment" | "upload";
  answers: Answers;
  /**
   * Why the family is still on this screen: a missing answer, a browser that cannot lock the check, one
   * that could not erase it, or an answer that could not be saved.
   * A new object each time, so each press moves to the field again.
   */
  problem: { field: Problem | "lock" | "erase" | "failed" } | null;
  /** Said once above a fresh Consent: the saved check could not be opened again. */
  notice: "notOpened" | null;
};

export const opening: State = {
  screen: "opening",
  answers: noAnswers,
  problem: null,
  notice: null,
};

const fresh: State = { ...opening, screen: "consent" };

/** `go` opens an address with a full page load, so nothing of the check stays in memory or behind Back. */
export function createCheck(vault: Vault, go: (address: string) => void) {
  let state = fresh;
  // Whether this tab has a saved check. From then on, answers are changed instead of started again.
  let begun = false;
  // Goes up when the family leaves a check, so an answer that comes later cannot change the screen.
  let visit = 0;
  let saving = false;
  // Storage work runs one at a time and in order, so erasing always comes after an earlier save.
  let queue: Promise<unknown> = Promise.resolve();
  const inOrder = <T>(work: () => Promise<T>) => {
    const done = queue.then(work);
    queue = done.catch(() => {});
    return done;
  };
  const listeners = new Set<() => void>();

  const set = (changes: Partial<State>) => {
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  };

  /** Saves the answers, then opens the next screen. If saving fails, the family stays and is told. */
  const saveAndOpen = async (
    screen: SavedScreen,
    answers: Answers,
    save: Vault["save"],
    field: "lock" | "failed",
  ) => {
    const mine = visit;
    saving = true;
    set({ problem: null });
    let changes: Partial<State>;
    let kept = begun;
    try {
      const saved: Saved = { version: 1, screen, answers };
      await inOrder(() => save(saved));
      kept = true;
      changes = { screen, answers, notice: null };
    } catch (error) {
      if (error instanceof Gone) {
        // Trying again cannot work: the family has to start again.
        kept = false;
        await inOrder(vault.erase).catch(() => {});
        changes = { ...fresh, notice: "notOpened" };
      } else changes = { problem: { field } };
    }
    saving = false;
    if (mine !== visit) return; // the family left this check meanwhile
    begun = kept;
    set(changes);
  };

  return {
    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** "Check a bill", or "Read the notice again". An unfinished check stays as it is. */
    begin() {
      if (state.screen === "declined") set(fresh);
    },

    answer(changes: Partial<Answers>) {
      if (saving) return;
      const answers = change(state.answers, changes);
      const solved = firstProblem(answers) !== state.problem?.field;
      set({ answers, problem: solved ? null : state.problem });
    },

    /** Nothing is saved before this. Moment opens only once the answers are locked on the phone. */
    async agree() {
      if (saving) return;
      const { answers } = state;
      const field = firstProblem(answers);
      if (field) return set({ problem: { field } });
      if (begun) await saveAndOpen("moment", answers, vault.save, "failed");
      else await saveAndOpen("moment", answers, vault.begin, "lock");
    },

    /** Where things are with the bill. */
    async choose(moment: Moment) {
      if (saving) return;
      const answers = { ...state.answers, moment };
      await saveAndOpen("upload", answers, vault.save, "failed");
    },

    /** "← Back". Everything answered so far stays. */
    async back() {
      const { screen, answers } = state;
      if (saving || (screen !== "moment" && screen !== "upload")) return;
      const previous = screen === "upload" ? "moment" : "consent";
      await saveAndOpen(previous, answers, vault.save, "failed");
    },

    /** "I do not agree". Every answer is forgotten, and erased if it was saved. */
    async decline() {
      visit++;
      begun = false;
      try {
        await inOrder(vault.erase);
        set({ ...fresh, screen: "declined" });
      } catch {
        // Declined says that nothing was kept, so it must not open.
        set({ ...fresh, problem: { field: "erase" } });
      }
    },

    /** "Discard everything", after the family has confirmed. S8 adds the other tabs and work in progress. */
    async discard() {
      visit++;
      begun = false;
      try {
        await inOrder(vault.erase);
        go("/");
      } catch {
        set({ ...fresh, problem: { field: "erase" } });
      }
    },
  };
}

export type Check = ReturnType<typeof createCheck>;
