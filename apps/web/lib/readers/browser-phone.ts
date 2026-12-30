import { settings } from "@bill-check/core";
import { openPdf } from "../check/pdf";
import { redraw } from "../check/picture";
import { cutOut } from "./cut-out";
import { getTools, haveTools } from "./download";
import type { Phone } from "./phone";
import { startReader } from "./readers";
import { siteCookies } from "./site-cookies";

// The phone itself: what the browser says about it, and what it can do.

/** Chrome-type browsers tell these. Where nothing is said, the phone is tried, and the time limits protect it. */
type Told = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
};

/** A very small program that uses SIMD. If the browser accepts it, the readers can run. */
const withSimd = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8,
  0, 65, 0, 253, 15, 253, 98, 11,
]);

function hasWasm() {
  // The page itself may not start WebAssembly, but it may ask whether a program is valid.
  try {
    return WebAssembly.validate(withSimd);
  } catch {
    return false;
  }
}

/** Measured on a phone with 8 cores: a third less time than with 1 thread. See S35 in docs/features/F2-add-a-bill.md. */
const mostThreads = 4;

export const browserPhone: Phone = {
  now: () => Date.now(),
  wait: (milliseconds) => new Promise((done) => setTimeout(done, milliseconds)),

  lacks() {
    if (!hasWasm()) return "no_wasm";
    const memory = (navigator as Told).deviceMemory;
    return memory !== undefined && memory <= settings.lowMemoryGb
      ? "low_memory"
      : null;
  },

  saves() {
    const { connection } = navigator as Told;
    if (connection?.saveData) return "data_saver";
    return /^(slow-)?2g$/.test(connection?.effectiveType ?? "")
      ? "slow_network"
      : null;
  },

  haveTools,
  getTools,
  threads: () =>
    globalThis.crossOriginIsolated
      ? Math.min(mostThreads, navigator.hardwareConcurrency || 1)
      : 1,
  startReader,
  openPdf,

  toSend: (picture, height, part) => redraw(picture, height, Infinity, part),

  cutOut,

  keepScreenOn() {
    let lock: WakeLockSentinel | undefined;
    let ended = false;
    // The browser ends it when the tab is hidden, so it is asked for again. If the phone refuses, reading goes on.
    const ask = async () => {
      if (ended || document.visibilityState !== "visible") return;
      const given = await navigator.wakeLock?.request("screen").catch(() => {});
      if (ended) void given?.release();
      else lock = given ?? undefined;
    };
    document.addEventListener("visibilitychange", ask);
    void ask();
    return () => {
      ended = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  },

  isOnline: () => navigator.onLine,

  send: (route, body, token, signal) =>
    fetch(`/api/v1/${route}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
      signal,
      credentials: siteCookies,
      cache: "no-store",
    }),
};
