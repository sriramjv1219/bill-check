// What this tab keeps, in sessionStorage. The browser forgets it when the tab closes.

export type TabNote = {
  /** The check this tab is working on. */
  id: string;
  /** The key that opens it, as text. Without it, the saved check cannot be read. */
  key: string;
  /** When the check was last used. */
  seen: number;
};

/**
 * Why everything was erased: the family chose it, 30 minutes passed, the clock went back, or they finished. The last has
 * a form of its own after a death (F6 S74.2).
 */
export type Why =
  "discarded" | "idle" | "clock" | "finished" | "finished_after_death";

/** F7 Q1: a copy that got no answer counts as not saved. */
export type CopyLeft = "saved";

const reasons: unknown[] = [
  "discarded",
  "idle",
  "clock",
  "finished",
  "finished_after_death",
] satisfies Why[];

/** What the next page has to say, and maybe to finish. It holds no answers, so it can stay until the next page has said it. */
export type Leaving = {
  why: Why;
  /** F7 S83.2: what became of the copy of a family that finished. Without it, none was sent. */
  copy?: CopyLeft;
  /** The ended screen was shown. After another reload, the family sees Start. */
  shown?: boolean;
} & (
  | { done: true }
  | {
      /** Erasing is not known to have worked. A page that opens meanwhile tries again. */
      done: false;
      /**
       * When the erasing began, in this tab or in the one that told it. A later try erases only the checks begun
       * up to then, because the family may have a newer check by now.
       */
      until: number;
      /** This tab's check then. It is erased whatever its time says, because the clock may have gone back. */
      id?: string;
    }
);

export interface Tab {
  read(): TabNote | null;
  write(note: TabNote): void;
  clear(): void;
  leaving(): Leaving | null;
  leave(leaving: Leaving | null): void;
}

const name = "bill-check";
const leavingName = "bill-check-leaving";

export const browserTab: Tab = {
  read() {
    try {
      const note = JSON.parse(sessionStorage.getItem(name) ?? "null");
      return typeof note?.id === "string" &&
        typeof note.key === "string" &&
        typeof note.seen === "number"
        ? note
        : null;
    } catch {
      return null; // damaged, or the browser refuses to store anything
    }
  },
  write: (note) => sessionStorage.setItem(name, JSON.stringify(note)),
  clear() {
    try {
      sessionStorage.removeItem(name);
    } catch {
      // The browser refuses to store anything, so there is no key to forget.
    }
  },
  leaving() {
    try {
      const leaving = JSON.parse(sessionStorage.getItem(leavingName) ?? "null");
      return reasons.includes(leaving?.why) ? leaving : null;
    } catch {
      return null;
    }
  },
  leave(leaving) {
    try {
      if (leaving) sessionStorage.setItem(leavingName, JSON.stringify(leaving));
      else sessionStorage.removeItem(leavingName);
    } catch {
      // Then the next page only leaves out the message.
    }
  },
};
