import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserPhone } from "./browser-phone";

// What the browser says about the phone, with a made-up browser.

let told: Record<string, unknown>;
let page: EventTarget & { visibilityState: string };
beforeEach(() => {
  told = { onLine: true };
  page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("navigator", told);
  vi.stubGlobal("document", page);
});
afterEach(() => void vi.unstubAllGlobals());

test("S21.7 a phone without WebAssembly and SIMD, or with little memory, is not used for photos", () => {
  expect(browserPhone.lacks()).toBeNull(); // nothing is said, so it is tried
  told.deviceMemory = 4;
  expect(browserPhone.lacks()).toBeNull();
  told.deviceMemory = 2;
  expect(browserPhone.lacks()).toBe("low_memory");
  vi.stubGlobal("WebAssembly", { validate: () => false });
  expect(browserPhone.lacks()).toBe("no_wasm");
  vi.stubGlobal("WebAssembly", undefined);
  expect(browserPhone.lacks()).toBe("no_wasm");
});

test.each([
  ["8 cores", true, 8, 4],
  ["2 cores", true, 2, 2],
  ["an unknown number of cores", true, undefined, 1],
  ["a browser that does not allow threads", false, 8, 1],
  ["a browser that does not know of it", undefined, 8, 1],
])("S22.1 the threads with %s", (_, allowed, cores, expected) => {
  vi.stubGlobal("crossOriginIsolated", allowed);
  told.hardwareConcurrency = cores;
  expect(browserPhone.threads()).toBe(expected);
});

test.each([
  [undefined, null],
  [{ effectiveType: "4g" }, null],
  [{ effectiveType: "3g", saveData: false }, null],
  [{ effectiveType: "2g" }, "slow_network"],
  [{ effectiveType: "slow-2g" }, "slow_network"],
  [{ effectiveType: "4g", saveData: true }, "data_saver"],
])("S21.4 a connection of %j", (connection, expected) => {
  told.connection = connection;
  expect(browserPhone.saves()).toBe(expected);
});

test("S24.4 the screen stays on again after the family came back, and is let go at the end", async () => {
  const release = vi.fn(async () => {});
  const request = vi.fn(async () => ({ release }));
  told.wakeLock = { request };
  const end = browserPhone.keepScreenOn();
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  page.visibilityState = "hidden";
  page.dispatchEvent(new Event("visibilitychange"));
  page.visibilityState = "visible";
  page.dispatchEvent(new Event("visibilitychange"));
  expect(request).toHaveBeenCalledTimes(2);
  await Promise.resolve();
  end();
  expect(release).toHaveBeenCalled();
  page.dispatchEvent(new Event("visibilitychange"));
  expect(request).toHaveBeenCalledTimes(2);
});

test("S24.4 a lock that is given after the end is let go at once", async () => {
  const release = vi.fn(async () => {});
  let give: (lock: unknown) => void = () => {};
  told.wakeLock = { request: () => new Promise((done) => (give = done)) };
  browserPhone.keepScreenOn()();
  give({ release });
  await vi.waitFor(() => expect(release).toHaveBeenCalled());
});

test("S25.7 a request goes to our own route, with the token and without cookies", async () => {
  const fetch = vi.fn<(...what: unknown[]) => Promise<Response>>(async () =>
    Response.json({}),
  );
  vi.stubGlobal("fetch", fetch);
  const { signal } = new AbortController();
  const about = { file: 7, at: 1 };
  await browserPhone.send("read", { a: 1 }, "secret", signal, about);
  expect(fetch).toHaveBeenCalledWith("/api/v1/read", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer secret",
    },
    body: '{"a":1}',
    signal,
    credentials: "omit",
    cache: "no-store",
  });
  await browserPhone.send("sessions", {}, null, signal);
  expect(fetch.mock.lastCall![1]).toMatchObject({
    headers: { "Content-Type": "application/json" },
  });
  expect(browserPhone.isOnline()).toBe(true);
});
