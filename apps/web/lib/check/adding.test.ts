import { expect, test, vi } from "vitest";
import { addFiles, type Ask, type Chosen } from "./adding";
import { madeUpOpener, madeUpPdf, madeUpPhoto } from "./memory";
import type { BillFile } from "./vault";

const file = madeUpPhoto;
const base = {
  opener: madeUpOpener,
  files: () => [],
  wait: () => new Promise<never>(() => {}),
  save: async () => {},
  ask: async () => null,
};
const always = new AbortController().signal;

test("S13.3 S13.4 S17.7 files are added in order, and each is saved before the next is opened", async () => {
  const steps: string[] = [];
  const opener = {
    ...madeUpOpener,
    redraw: async (picture: Blob) => {
      steps.push(`open ${(await picture.text()).slice(-3)}`);
      return madeUpOpener.redraw(picture, 1);
    },
  };
  const save = async ({ name }: { name: string }, original: Uint8Array) => {
    await new Promise((done) => setTimeout(done));
    steps.push(
      `saved ${name}: ${new TextDecoder().decode(original).slice(-3)}`,
    );
  };
  const progress = vi.fn();
  const two = [file("one"), file("two")];
  expect(
    await addFiles(two, { ...base, opener, save }, always, progress),
  ).toEqual([]);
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
  const refused = await addFiles(chosen, { ...base, save }, always, () => {});
  expect(refused).toEqual([{ reason: "open", names: ["a", "in the cloud"] }]);
  expect(save.mock.calls.map(([about]: unknown[]) => about)).toMatchObject([
    { name: "b" },
    { name: "c" },
  ]);
});

test("a mistake of our own is not blamed on the file", async () => {
  const opener = {
    ...madeUpOpener,
    redraw: () => Promise.reject(new TypeError("ours")),
  };
  await expect(
    addFiles([file("a")], { ...base, opener }, always, () => {}),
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
      { ...base, opener: { ...madeUpOpener, redraw }, save },
      leaving.signal,
      () => {},
    ),
  ).rejects.toThrow("left");
  expect(redraw).toHaveBeenCalledTimes(1);
  expect(save).not.toHaveBeenCalled();
});

/** Adds files to a check that already has some, and tells which were added and refused. */
const add = async (chosen: Chosen[], files: Pick<BillFile, "pages">[] = []) => {
  const all = [...files];
  const added: string[] = [];
  const save = async (about: Omit<BillFile, "place">) => {
    all.push(about);
    added.push(about.name);
  };
  const refused = await addFiles(
    chosen,
    { ...base, files: () => all, save },
    always,
    () => {},
  );
  return { added, refused };
};

test("S15.1 20 files are accepted, and the extra ones are refused", async () => {
  const many = Array.from({ length: 22 }, (_, i) => file(`${i + 1}`));
  const { added, refused } = await add(many);
  expect(added).toHaveLength(20);
  expect(refused).toEqual([{ reason: "files", names: ["21", "22"] }]);
});

test("S15.2 25 MB is accepted. One byte more is refused before the file is read", async () => {
  const sized = (name: string, size: number) =>
    Object.defineProperty(file(name), "size", { value: size }) as Chosen;
  const large = sized("large", 25 * 1024 * 1024 + 1);
  const read = vi.spyOn(large, "slice");
  // Only what it says of its size is made up, so that no test needs 25 MB.
  const { added, refused } = await add([
    sized("just right", 25 * 1024 * 1024),
    large,
  ]);
  expect(added).toEqual(["just right"]);
  expect(refused).toEqual([{ reason: "size", names: ["large"] }]);
  expect(read).not.toHaveBeenCalled();
});

test("S15.3 page 60 is accepted, and page 61 is refused", async () => {
  const { added, refused } = await add(
    [file("page 60"), file("page 61")],
    [{ pages: 40 }, { pages: 19 }],
  );
  expect(added).toEqual(["page 60"]);
  expect(refused).toEqual([{ reason: "pages", names: ["page 61"] }]);
});

test("S15.4 60 million pixels are accepted. More are refused before the photo is opened", async () => {
  const sized = (name: string, width: number, height: number): Chosen => {
    const start = new Uint8Array(33);
    start.set(new TextEncoder().encode("?PNG\r\n\x1a\n"));
    start[0] = 0x89;
    new DataView(start.buffer).setUint32(16, width);
    new DataView(start.buffer).setUint32(20, height);
    return Object.assign(new Blob([start]), { name });
  };
  const redraw = vi.spyOn(madeUpOpener, "redraw");
  const { added, refused } = await add([
    sized("just right", 10_000, 6_000),
    sized("large", 60_000_001, 1),
  ]);
  expect(added).toEqual(["just right"]);
  expect(refused).toEqual([{ reason: "pixels", names: ["large"] }]);
  expect(redraw).toHaveBeenCalledTimes(1);
  redraw.mockRestore();
});

test("S15.5 S15.7 the first bytes decide, whatever the name says", async () => {
  const named = (name: string, text: string) =>
    Object.assign(new Blob([text], { type: "image/jpeg" }), { name });
  const { added, refused } = await add([
    named("bill.jpg", "only text"),
    file("photo.txt"),
    named("scan.tif", "II*\0"),
  ]);
  expect(added).toEqual(["photo.txt"]);
  expect(refused).toEqual([
    { reason: "kind", names: ["bill.jpg"] },
    { reason: "open", names: ["scan.tif"] },
  ]);
});

test("S14.1 S14.2 a PDF is added with its pages, between the photos", async () => {
  const save = vi.fn(async () => {});
  const chosen = [file("one"), madeUpPdf("bill.pdf", "3 pages"), file("two")];
  await addFiles(chosen, { ...base, save }, always, () => {});
  expect(save.mock.calls.map(([about]: unknown[]) => about)).toMatchObject([
    { name: "one", type: "image/jpeg", pages: 1 },
    { name: "bill.pdf", type: "application/pdf", pages: 3, small: null },
    { name: "two", type: "image/jpeg", pages: 1 },
  ]);
});

test("S14.4 S15.3 S15.7 a damaged PDF or one with too many pages does not stop the others", async () => {
  const { added, refused } = await add(
    [
      madeUpPdf("damaged.pdf", "damaged"),
      madeUpPdf("21.pdf", "21 pages"),
      madeUpPdf("20.pdf", "20 pages"),
      madeUpPdf("1.pdf", "1 pages"),
    ],
    [{ pages: 40 }],
  );
  expect(added).toEqual(["20.pdf"]);
  expect(refused).toEqual([
    { reason: "open", names: ["damaged.pdf"] },
    { reason: "pages", names: ["21.pdf", "1.pdf"] },
  ]);
});

test("S16.2 S16.3 a protected PDF is asked about until it opens", async () => {
  const save = vi.fn(async () => {});
  const answers = ["wrong", "", "abc"];
  const ask = vi.fn<Ask>(async () => answers.shift()!);
  const chosen = [madeUpPdf("locked.pdf", "3 pages password abc")];
  await addFiles(chosen, { ...base, save, ask }, always, () => {});
  expect(ask.mock.calls).toEqual([
    ["locked.pdf", false],
    ["locked.pdf", true],
    ["locked.pdf", true],
  ]);
  const about = (save.mock.calls as unknown[][])[0]![0];
  expect(about).toMatchObject({ pages: 3, password: true });
  expect(JSON.stringify(about)).not.toContain("abc");
});

test("S16.3 with another file instead, the protected one is left out without a message", async () => {
  const { added, refused } = await add([
    madeUpPdf("locked.pdf", "3 pages password abc"),
    file("photo"),
  ]);
  expect(added).toEqual(["photo"]);
  expect(refused).toEqual([]);
});

test("S14.4 S15.7 a file that the phone does not hand over is given up, and the others are added", async () => {
  let now = false;
  // A controlled clock: time passes only for the file that is stuck.
  const wait = () =>
    new Promise((done) => {
      if (now) setTimeout(done);
    });
  const stuck = Object.assign(file("in the cloud"), {
    slice: () => {
      now = true;
      return { arrayBuffer: () => new Promise(() => {}) };
    },
  }) as unknown as Chosen;
  const save = vi.fn(async () => {
    now = false;
  });
  const next = file("next");
  const slice = next.slice.bind(next);
  next.slice = (...all) => {
    now = false;
    return slice(...all);
  };
  const refused = await addFiles(
    [stuck, next],
    { ...base, wait, save },
    always,
    () => {},
  );
  expect(refused).toEqual([{ reason: "open", names: ["in the cloud"] }]);
  expect(save).toHaveBeenCalledTimes(1);
});
