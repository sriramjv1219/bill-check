// What this tab keeps, in sessionStorage. The browser forgets it when the tab closes.

export type TabNote = {
  /** The check this tab is working on. */
  id: string;
  /** The key that opens it, as text. Without it, the saved check cannot be read. */
  key: string;
  /** When the check was last used. */
  seen: number;
};

/** Why everything was erased: the family chose it, 30 minutes passed, or the clock went back. */
export type Why = "discarded" | "idle" | "clock";

const reasons: unknown[] = ["discarded", "idle", "clock"] satisfies Why[];

/** What the next page has to say, and maybe to finish. It holds no answers, so it can stay until the next page has said it. */
export type Leaving = {
  why: Why;
  /** False until erasing is known to have worked. A page that opens meanwhile tries again. */
  done: boolean;
  /**
   * Set if another tab began the erasing, at this time. That tab erases everything. This one erases only
   * what was last used before then, because it may hear of it late, when the family has a newer check.
   */
  until?: number;
  /** The ended screen was shown. After another reload, the family sees Start. */
  shown?: boolean;
};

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
