import { expect, test, vi } from "vitest";
import { addFiles } from "./adding";
import { madeUpOpener } from "./memory";

const file = (name: string, text = name) =>
  Object.assign(new Blob([text], { type: "image/jpeg" }), { name });
const always = new AbortController().signal;

test("S13.3 S13.4 S17.7 files are added in order, and each is saved before the next is opened", async () => {
  const steps: string[] = [];
  const opener = {
    ...madeUpOpener,
    redraw: async (picture: Blob) => {
      steps.push(`open ${await picture.text()}`);
      return madeUpOpener.redraw(picture, 1);
    },
  };
  const save = async ({ name }: { name: string }, original: Uint8Array) => {
    await new Promise((done) => setTimeout(done));
    steps.push(`saved ${name}: ${new TextDecoder().decode(original)}`);
  };
  const progress = vi.fn();
  const two = [file("one"), file("two")];
  expect(await addFiles(two, opener, save, always, progress)).toEqual([]);
  expect(steps).toEqual([
    "open one",
    "saved one: one",
    "open two",
    "saved two: two",
  ]);
  expect(progress).toHaveBeenCalledTimes(2);
});

test("S14.4 S15.7 files that cannot be opened are named together, and the others are added", async () => {
  const gone = Object.assign(file("in the cloud"), {
    arrayBuffer: () => Promise.reject(new DOMException("", "NotReadableError")),
  });
  const chosen = [file("a", "damaged"), file("b"), gone, file("c")];
  const save = vi.fn(async () => {});
  const refused = await addFiles(chosen, madeUpOpener, save, always, () => {});
  expect(refused).toEqual([{ reason: "open", names: ["a", "in the cloud"] }]);
  expect(save.mock.calls.map(([about]: unknown[]) => about)).toMatchObject([
    { name: "b" },
    { name: "c" },
  ]);
});

test("a mistake of our own is not blamed on the file", async () => {
  const opener = { redraw: () => Promise.reject(new TypeError("ours")) };
  await expect(
    addFiles(
      [file("a")],
      opener,
      async () => {},
      always,
      () => {},
    ),
  ).rejects.toThrow("ours");
});

test("S8.7 nothing is saved or opened after the family left", async () => {
  const leaving = new AbortController();
  const redraw = vi.fn(async (picture: Blob) => {
    leaving.abort(new Error("left"));
    return madeUpOpener.redraw(picture, 1);
  });
  const save = vi.fn(async () => {});
  await expect(
    addFiles(
      [file("a"), file("b")],
      { redraw },
      save,
      leaving.signal,
      () => {},
    ),
  ).rejects.toThrow("left");
  expect(redraw).toHaveBeenCalledTimes(1);
  expect(save).not.toHaveBeenCalled();
});
