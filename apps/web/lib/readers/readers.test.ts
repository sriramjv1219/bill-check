import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { answer, type FromReader, type Seen, type ToReader } from "./messages";
import { Updated } from "../check/updated";
import { ReaderFailed, startReader } from "./readers";

// Both sides of a reader, with a made-up worker between them. The real readers run in e2e/.

class MadeUpWorker {
  static last: MadeUpWorker;
  sent: ToReader[] = [];
  running = true;
  onmessage: (event: { data: FromReader }) => void = () => {};
  onerror: (event: { preventDefault: () => void }) => void = () => {};
  constructor() {
    MadeUpWorker.last = this;
  }
  postMessage(message: ToReader) {
    this.sent.push(message);
  }
  terminate() {
    this.running = false;
  }
  say = (data: FromReader) => this.onmessage({ data });
}
const seen: Seen = { words: [], shape: 0.7, pose: { turn: 90, tilt: 0 } };
const picture = new Blob(["a"]);

beforeEach(() => {
  vi.stubGlobal("Worker", MadeUpWorker);
  vi.stubGlobal("location", { origin: "http://localhost" });
});
afterEach(() => void vi.unstubAllGlobals());

async function started() {
  const tools = Object.fromEntries(
    ["ort.wasm", "find-text.onnx", "read-text.onnx", "letters.txt"].map(
      (name) => [name, new ArrayBuffer(1)],
    ),
  );
  const { reader, ready } = startReader(
    "paddle",
    {
      ...tools,
      "tesseract-core.js": new ArrayBuffer(1),
    },
    4,
  );
  const worker = MadeUpWorker.last;
  worker.say({ is: "alive" });
  worker.say({ is: "ready" });
  await ready;
  return { reader, worker };
}

test("S28.5 a reader gets its own tools and one picture, and nothing else", async () => {
  const { reader, worker } = await started();
  const reading = reader.read(picture, seen.pose);
  worker.say({ is: "read", job: 1, seen });
  expect(await reading).toBe(seen);
  const [start, read] = worker.sent;
  expect(Object.keys(start!)).toEqual(["do", "files", "folder", "threads"]);
  expect(start).toMatchObject({ threads: 4 });
  expect(Object.keys((start as { files: object }).files)).toEqual([
    "ort.wasm",
    "find-text.onnx",
    "read-text.onnx",
    "letters.txt",
  ]);
  expect(read).toEqual({ do: "read", job: 1, picture, pose: seen.pose });
});

test("an answer to an earlier question is thrown away", async () => {
  const { reader, worker } = await started();
  void reader.read(picture);
  const second = reader.read(picture);
  let answered = false;
  void second.then(() => (answered = true));
  worker.say({ is: "read", job: 1, seen: { ...seen, shape: 9 } });
  await Promise.resolve();
  expect(answered).toBe(false);
  worker.say({ is: "read", job: 2, seen });
  expect(await second).toBe(seen);
});

test.each<[string, (worker: MadeUpWorker) => void]>([
  ["says that it failed", (worker) => worker.say({ is: "failed", job: 1 })],
  ["crashes", (worker) => worker.onerror({ preventDefault: () => {} })],
])("S25.4 a reader that %s is ended", async (_, fail) => {
  const { reader, worker } = await started();
  const reading = reader.read(picture);
  fail(worker);
  await expect(reading).rejects.toThrow();
  expect(worker.running).toBe(false);
});

test("S28.1 a reader that is stopped ends at once", async () => {
  const { reader, worker } = await started();
  const reading = reader.read(picture);
  reader.stop();
  await expect(reading).rejects.toThrow();
  expect(worker.running).toBe(false);
});

test("a worker answers each picture, and never tells the text of an error", async () => {
  const said: FromReader[] = [];
  const self = { postMessage: (message: FromReader) => said.push(message) } as {
    onmessage?: (event: { data: ToReader }) => Promise<void>;
  };
  vi.stubGlobal("self", self);
  answer(async (_, folder, threads) => async (picture) => {
    if ((await picture.text()) === "bad") throw new Error("Gauze Swab");
    return { ...seen, shape: folder.length + threads };
  });
  const send = (data: ToReader) => self.onmessage!({ data });
  await send({ do: "read", job: 1, picture }); // too early
  await send({ do: "start", files: {}, folder: "abc", threads: 4 });
  await send({ do: "read", job: 2, picture });
  await send({ do: "read", job: 3, picture: new Blob(["bad"]) });
  expect(said).toEqual([
    { is: "alive" },
    { is: "failed", job: 1 },
    { is: "ready" },
    { is: "read", job: 2, seen: { ...seen, shape: 7 } },
    { is: "failed", job: 3 },
  ]);
});

/** The page has two scripts of its own. Each address gives this status, or nothing without a signal. */
function site(status: (address: string) => number | null) {
  vi.stubGlobal("document", {
    querySelectorAll: () => [{ src: "/_next/a.js" }, { src: "/_next/b.js" }],
  });
  vi.stubGlobal("fetch", async (address: string) => {
    const found = status(address);
    if (found === null) throw new TypeError();
    return new Response("", { status: found });
  });
}

test.each([
  [
    "a script of the page is gone",
    (at: string) => (at.includes("b.js") ? 404 : 200),
    Updated,
  ],
  ["nothing is gone, so the browser cannot run it", () => 200, ReaderFailed],
  ["there is no signal", () => null, ReaderFailed],
])("S17.8 S25.4 a worker that does not load: %s", async (_, status, error) => {
  site(status);
  const { ready } = startReader("tesseract", {});
  const { last } = MadeUpWorker;
  last.onerror({ preventDefault: () => {} });
  await expect(ready).rejects.toThrow(error);
  expect(last.running).toBe(false);
});

test("S28.1 a reader that dies while nobody waits says so at the next picture", async () => {
  const { reader, worker } = await started();
  worker.onerror({ preventDefault: () => {} });
  await expect(reader.read(picture)).rejects.toThrow(ReaderFailed);
});
