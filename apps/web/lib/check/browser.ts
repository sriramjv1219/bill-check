import { createCheck } from "./check";
import { indexedDbStore } from "./indexed-db";
import { browserTab } from "./tab";
import { createVault } from "./vault";

const now = () => Date.now();

// The check in this tab, with the browser's own storage. Nothing is touched until a function is called.
export const vault = createVault(indexedDbStore, browserTab, now);
export const check = createCheck(vault, {
  go: (address) => location.replace(address),
  now,
});
