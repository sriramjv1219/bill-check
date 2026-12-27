// What this tab keeps, in sessionStorage. The browser forgets it when the tab closes.

export type TabNote = {
  /** The check this tab is working on. */
  id: string;
  /** The key that opens it, as text. Without it, the saved check cannot be read. */
  key: string;
  /** When the check was last used. */
  seen: number;
};

export interface Tab {
  read(): TabNote | null;
  write(note: TabNote): void;
  clear(): void;
}

const name = "bill-check";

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
};
