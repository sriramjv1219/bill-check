import { createCheck } from "./check";
import { indexedDbStore } from "./indexed-db";
import { browserTab } from "./tab";
import { createVault } from "./vault";

// The check in this tab, with the browser's own storage. Nothing is touched until a function is called.
export const vault = createVault(indexedDbStore, browserTab, Date.now);
export const check = createCheck(vault, (address) => location.replace(address));
