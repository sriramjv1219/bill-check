import { cookie } from "./enabled.mts";
import type { Run } from "./run";
import type { Speed } from "./speed";

// The results of the phone tests stay in this browser, until they are copied or erased. They are never sent.

export type Results = {
  current: Run | null;
  done: Run[];
  speed: Speed[];
  /** Only the browser tests set this: how many times as fast as 3G the slow download is. */
  faster?: number;
};

const key = "phone-tests";
const none: Results = { current: null, done: [], speed: [] };
const changed = new EventTarget();

/** As it is stored. A screen can compare it with what it showed before. */
export const stored = () => localStorage.getItem(key) ?? "";

export function subscribe(listener: () => void) {
  changed.addEventListener("change", listener);
  return () => changed.removeEventListener("change", listener);
}

export function read(text: string): Results {
  try {
    return { ...none, ...JSON.parse(text || "{}") };
  } catch {
    return none;
  }
}

export const load = () => read(stored());

/** Reads again before it writes, because a test runs over several pages. */
export function save(changes: Partial<Results>) {
  localStorage.setItem(key, JSON.stringify({ ...load(), ...changes }));
  changed.dispatchEvent(new Event("change"));
}

/** Puts a run with the results, and lets the app be served as usual again. */
export function end(run: Run) {
  run.ended = Date.now();
  save({ current: null, done: [...load().done, run] });
  mark(false);
}

export function erase() {
  localStorage.removeItem(key);
  changed.dispatchEvent(new Event("change"));
}

/** The app is served with memory and threads allowed only while this is set. */
export const mark = (on: boolean) =>
  void (document.cookie = `${cookie}=1; path=/; SameSite=Lax; Max-Age=${on ? 86_400 : 0}`);
