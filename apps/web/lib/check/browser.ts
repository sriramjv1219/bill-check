import { loadLaterScreens } from "./load-screens";
import { browserPhone } from "../readers/browser-phone";
import { createCheck } from "./check";
import { indexedDbStore } from "./indexed-db";
import { loadItems, loadPageRules } from "./load-items";
import { countPages, preparePdf } from "./pdf";
import { redraw } from "./picture";
import { browserTab, type Why } from "./tab";
import { createVault } from "./vault";

const now = () => Date.now();

let channel: BroadcastChannel | undefined;
type Message = { why: Why; at: number };

// The check in this tab, with the browser's own storage. Nothing is touched until a function is called.
export const vault = createVault(indexedDbStore, browserTab, now);
export const check = createCheck(vault, {
  tab: browserTab,
  phone: browserPhone,
  opener: {
    redraw,
    countPages,
    prepare() {
      void preparePdf();
      // Both are fetched early, so they are there if the signal is lost later. Tried again when the bill is read.
      loadItems().catch(() => {});
      loadPageRules().catch(() => {});
      // With them the builder of the papers and its font, so that a new release cannot take them away (S72.1).
      loadLaterScreens()
        .then(({ loadMaker }) => loadMaker())
        .catch(() => {});
    },
  },
  loadItems,
  go: (address) => location.replace(address),
  path: () => location.pathname,
  now,
  wait: (milliseconds) => new Promise((done) => setTimeout(done, milliseconds)),
  trail: {
    read: () => {
      const id: unknown = history.state?.billCheck;
      return typeof id === "string" ? id : null;
    },
    // Next.js keeps its own notes there, so those stay.
    write: (billCheck) =>
      history.replaceState({ ...history.state, billCheck }, ""),
  },
  tellOthers: (why) =>
    channel?.postMessage({ why, at: now() } satisfies Message),
});

/** Runs when a page opens: listens to the other tabs, then brings back this tab's check. */
export function startCheck() {
  if (!channel) {
    channel = new BroadcastChannel("bill-check");
    channel.onmessage = ({ data }: MessageEvent<Message>) =>
      void check.heard(data.why, data.at);
    // The browser's Back button can bring back a page as it was left, after its check was erased. So the
    // page is closed and hidden when it is left, and loaded again when it comes back.
    addEventListener("pagehide", () => {
      check.close();
      document.documentElement.hidden = true;
    });
    addEventListener("pageshow", ({ persisted }) => {
      if (persisted) location.reload();
    });
    // Seen before any button hears of them. A screen reader gives clicks without a touch.
    const first = { capture: true, passive: true };
    for (const event of ["pointerdown", "click", "keydown", "input", "scroll"])
      addEventListener(event, () => check.noticed(true), first);
    addEventListener("online", () => check.online());
    addEventListener("focus", () => check.noticed(false));
    document.addEventListener("visibilitychange", () => check.noticed(false));
  }
  void check.start();
}
