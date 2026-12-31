import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

// S21, with two small files and a made-up network. The real ones are tested in e2e/.

const { bytesOf, made, byAddress } = vi.hoisted(() => {
  const bytesOf = (name: string) =>
    new TextEncoder().encode(`${name} `.repeat(100));
  return {
    bytesOf,
    made: ["one.bin", "two.bin"],
    byAddress: new Set<string>(),
  };
});
vi.mock("./files", () => {
  const files = made.map((name) => ({
    name,
    size: bytesOf(name).length,
    get sha256() {
      return createHash("sha256").update(bytesOf(name)).digest("hex");
    },
  }));
  return {
    byAddress,
    files,
    folder: "/readers/now/",
    totalSize: files.reduce((sum, { size }) => sum + size, 0),
  };
});

const { Updated } = await import("../check/updated");
const { forgetKept, getTools, haveTools, NoTools } = await import("./download");

type Give = "right" | "damaged" | "short" | "missing" | "stuck" | "slow";
/** What the network does with each file, one after the other. The last one stays. */
let network: Record<string, Give[]>;
let asked: string[];
let store: Map<string, Uint8Array>;
let full: boolean;
/** The whole version is gone from our site. */
let gone: boolean;
/** The browser's ordinary cache has what was downloaded. */
let cached: boolean;
/** Nothing answers, and nothing fails either. */
let hangs: boolean;

beforeEach(() => {
  vi.useFakeTimers();
  forgetKept();
  byAddress.clear();
  gone = false;
  cached = true;
  hangs = false;
  network = {};
  asked = [];
  store = new Map();
  full = false;
  vi.stubGlobal("caches", {
    open: async () => ({
      match: async (name: string) =>
        store.has(name) ? new Response(store.get(name)!.slice()) : undefined,
      async put(name: string, response: Response) {
        if (full) throw new Error("QuotaExceededError");
        store.set(name, new Uint8Array(await response.arrayBuffer()));
      },
      keys: async () =>
        [...store.keys()].map((name) => ({ url: `http://localhost${name}` })),
      delete: async (url: string) => store.delete(new URL(url).pathname),
    }),
  });
  vi.stubGlobal(
    "fetch",
    async (address: string, { signal, cache }: RequestInit) => {
      if (cache === "only-if-cached")
        return new Response("", { status: cached ? 200 : 504 });
      if (cache === "no-store" && hangs)
        return new Promise<Response>((_, reject) =>
          signal?.addEventListener("abort", () => reject(signal.reason)),
        );
      if (cache === "no-store")
        return new Response("", {
          status: gone && address.endsWith("LICENCES.txt") ? 404 : 200,
        });
      signal!.throwIfAborted();
      const name = address.split("/").at(-1)!;
      asked.push(`${name}${cache === "reload" ? " again" : ""}`);
      const plan = network[name] ?? [];
      const give = (plan.length > 1 ? plan.shift() : plan[0]) ?? "right";
      if (give === "missing") return new Response("", { status: 404 });
      const bytes = bytesOf(name);
      if (give === "damaged") bytes[5] = 0;
      const pieces =
        give === "short"
          ? [bytes.slice(0, 50)]
          : give === "stuck"
            ? [bytes.slice(0, 50), null]
            : give === "slow"
              ? Array.from(bytes, (_, i) => bytes.slice(i, i + 1))
              : [bytes.slice(0, 300), bytes.slice(300)];
      return new Response(
        new ReadableStream({
          start: (stream) =>
            signal!.addEventListener("abort", () =>
              stream.error(signal!.reason),
            ),
          async pull(stream) {
            const piece = pieces.shift();
            if (piece === null) return new Promise(() => {});
            if (!piece) return stream.close();
            if (give === "slow")
              await new Promise((done) => setTimeout(done, 1000));
            stream.enqueue(piece);
          },
        }),
      );
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const never = new AbortController().signal;
async function get(agreed = false, signal = never) {
  const shares: number[] = [];
  let over = false;
  const job = getTools((share) => shares.push(share), signal, agreed);
  const end = () => void (over = true);
  job.then(end, end);
  while (!over) await vi.advanceTimersByTimeAsync(500);
  return { got: await job, shares };
}

test("S21.2 S21.6 the files are downloaded once, with the real progress, and stay", async () => {
  expect(await haveTools()).toBe(false);
  const { got, shares } = await get();
  expect(Object.keys(got)).toEqual(made);
  expect(new Uint8Array(got["one.bin"]!)).toEqual(bytesOf("one.bin"));
  expect(shares.at(-1)).toBe(1);
  expect(shares).toEqual([...shares].sort((a, b) => a - b));
  expect(await haveTools()).toBe(true);
  const again = await get();
  expect(Object.keys(again.got)).toEqual(made);
  expect(asked).toEqual(made);
});

test.each<Give>(["damaged", "short", "missing", "stuck"])(
  "S21.3 a file that is %s is tried once more, and then used",
  async (give) => {
    network["one.bin"] = [give, "right"];
    const { got, shares } = await get();
    expect(new Uint8Array(got["one.bin"]!)).toEqual(bytesOf("one.bin"));
    expect(asked[0]).toBe("one.bin");
    // A copy that arrived, but was wrong, must not come from the browser's own cache again.
    expect(asked[1]).toBe("one.bin again");
    expect(shares.at(-1)).toBe(1);
  },
);

test.each<Give>(["damaged", "short", "missing", "stuck"])(
  "S21.3 a file that is %s twice: the phone counts as unfit, and nothing wrong is kept",
  async (give) => {
    network["two.bin"] = [give];
    await expect(get()).rejects.toMatchObject({ why: "load_failed" });
    expect(asked).toEqual(["one.bin", "two.bin", "two.bin again"]);
    expect([...store.keys()]).toEqual(["/readers/now/one.bin"]);
    expect(NoTools).toBeDefined();
  },
);

test("S21.3 a copy on the phone that was damaged since is replaced", async () => {
  store.set("/readers/now/one.bin", new Uint8Array(3));
  await get();
  expect(store.get("/readers/now/one.bin")).toEqual(bytesOf("one.bin"));
});

test("S21.4 a download that would take longer than 2 minutes is given up after 10 seconds", async () => {
  network["one.bin"] = ["slow"];
  const before = Date.now();
  await expect(get()).rejects.toMatchObject({ why: "slow_network" });
  expect(Date.now() - before).toBeLessThan(12_000);
});

test("S21.5 not if the family agreed to wait", async () => {
  network["one.bin"] = ["slow"];
  const { got } = await get(true);
  expect(Object.keys(got)).toEqual(made);
});

test("S27.3 a download that was stopped goes on with the files that are missing", async () => {
  network["two.bin"] = ["stuck"];
  const stop = new AbortController();
  // Not after a fixed time: the clock is made up, and checking the first file takes real time.
  const leave = setInterval(() => {
    if (asked.includes("two.bin")) stop.abort(new Error("left"));
  }, 500);
  await expect(get(false, stop.signal)).rejects.toThrow("left");
  clearInterval(leave);
  network = {};
  asked = [];
  await get();
  expect(asked).toEqual(["two.bin"]);
});

test("S28.1 a download that begins just after another was stopped is a new one", async () => {
  network["one.bin"] = ["stuck", "right"];
  const stop = new AbortController();
  const first = getTools(() => {}, stop.signal);
  first.catch(() => {});
  await vi.waitFor(() => expect(asked).toEqual(["one.bin"]));
  stop.abort(new Error("left"));
  const { got } = await get();
  expect(Object.keys(got)).toEqual(made);
  await expect(first).rejects.toThrow("left");
});

test("without room on the phone, the files are used from memory", async () => {
  full = true;
  await get();
  expect(await haveTools()).toBe(true);
  await get();
  expect(asked).toEqual(made);
});

test("files of an earlier version leave the phone once the new ones are complete", async () => {
  store.set("/readers/before/one.bin", new Uint8Array(3));
  network["two.bin"] = ["missing"];
  await expect(get()).rejects.toThrow();
  expect(store.has("/readers/before/one.bin")).toBe(true);
  network = {};
  await get();
  expect([...store.keys()]).toEqual(made.map((name) => `/readers/now/${name}`));
});

test("a download that is on its way is shared", async () => {
  const [first, second] = await Promise.all([get(), get()]);
  expect(asked).toEqual(made);
  expect(first.got).toBe(second.got);
  expect(second.shares.at(-1)).toBe(1);
});

test("S17.8 if the whole version is gone from our site, the app was updated", async () => {
  network["one.bin"] = ["missing"];
  gone = true;
  await expect(get()).rejects.toThrow(Updated);
});

test("S21.4 S21.6 a file that is used by address counts only while the browser still has it", async () => {
  await get();
  byAddress.add("two.bin");
  forgetKept(); // the page is opened again
  expect(await haveTools()).toBe(true);
  forgetKept();
  cached = false;
  expect(await haveTools()).toBe(false);
  asked = [];
  await get();
  expect(asked).toEqual(["two.bin"]);
  // It was just downloaded, so it is not looked for again.
  expect(await haveTools()).toBe(true);
});

test("S21.3 a connection that hangs does not hold up the bill while an update is looked for", async () => {
  network["one.bin"] = ["missing"];
  hangs = true;
  const failed = vi.fn();
  get().catch(failed);
  await vi.advanceTimersByTimeAsync(15_000);
  expect(failed).toHaveBeenCalledOnce();
  expect(failed.mock.calls[0]![0]).toBeInstanceOf(NoTools);
});
