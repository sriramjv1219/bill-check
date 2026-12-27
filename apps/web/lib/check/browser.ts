import { createCheck } from "./check";
import { indexedDbStore } from "./indexed-db";
import { browserTab, type Leaving } from "./tab";
import { createVault } from "./vault";

const now = () => Date.now();

let channel: BroadcastChannel | undefined;

// The check in this tab, with the browser's own storage. Nothing is touched until a function is called.
export const vault = createVault(indexedDbStore, browserTab, now);
export const check = createCheck(vault, {
  tab: browserTab,
  go: (address) => location.replace(address),
  path: () => location.pathname,
  now,
  wait: (milliseconds) => new Promise((done) => setTimeout(done, milliseconds)),
  tellOthers: (why) => channel?.postMessage(why),
});

/** Runs when a page opens: listens to the other tabs, then brings back this tab's check. */
export function startCheck() {
  if (!channel) {
    channel = new BroadcastChannel("bill-check");
    channel.onmessage = ({ data }: MessageEvent<Leaving["why"]>) =>
      void check.heard(data);
    // The browser's Back button can bring back a page as it was left, after its check was erased. So the
    // page is hidden when it is left, and loaded again when it comes back.
    addEventListener("pagehide", () => {
      document.documentElement.hidden = true;
    });
    addEventListener("pageshow", ({ persisted }) => {
      if (persisted) location.reload();
    });
  }
  void check.start();
}
