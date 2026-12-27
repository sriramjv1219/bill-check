import { afterEach, expect, test, vi } from "vitest";
import { browserTab } from "./tab";

afterEach(() => vi.unstubAllGlobals());

const sessionStorage = (items: Record<string, string> = {}) => ({
  getItem: (name: string) => items[name] ?? null,
  setItem: (name: string, value: string) => void (items[name] = value),
  removeItem: (name: string) => void delete items[name],
});

test("the tab keeps the key until it is cleared", () => {
  vi.stubGlobal("sessionStorage", sessionStorage());
  expect(browserTab.read()).toBeNull();
  browserTab.write({ id: "a", key: "b", seen: 1 });
  expect(browserTab.read()).toEqual({ id: "a", key: "b", seen: 1 });
  browserTab.clear();
  expect(browserTab.read()).toBeNull();
});

test("damaged notes, or a browser that refuses, count as nothing", () => {
  for (const note of [
    "{",
    "5",
    '{"id":1,"key":"b","seen":1}',
    '{"id":"a","seen":1}',
    '{"id":"a","key":"b"}',
  ]) {
    vi.stubGlobal("sessionStorage", sessionStorage({ "bill-check": note }));
    expect(browserTab.read()).toBeNull();
  }
  vi.stubGlobal("sessionStorage", undefined);
  expect(browserTab.read()).toBeNull();
  expect(() => browserTab.clear()).not.toThrow();
});
