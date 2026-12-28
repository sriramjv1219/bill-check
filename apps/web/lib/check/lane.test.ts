import { afterEach, expect, test, vi } from "vitest";
import { Cancelled, createLane, Late } from "./lane";

afterEach(() => void vi.useRealTimers());

const timed = () => {
  vi.useFakeTimers();
  return createLane((time) => new Promise((done) => setTimeout(done, time)));
};
const pass = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);
const takes = (seconds: number) =>
  new Promise((done) => setTimeout(done, seconds * 1000));

test("S12.3 twenty slow saves in a row all have their own time", async () => {
  const lane = timed();
  const saved: number[] = [];
  const all = Promise.allSettled(
    Array.from({ length: 20 }, (_, i) =>
      lane.run(async () => {
        await takes(4);
        saved.push(i);
      }, 5000),
    ),
  );
  await pass(80);
  expect((await all).every(({ status }) => status === "fulfilled")).toBe(true);
  expect(saved).toEqual(Array.from({ length: 20 }, (_, i) => i));
});

test("S12.1 a step that takes too long is cancelled before the caller hears that it failed", async () => {
  const lane = timed();
  const events: string[] = [];
  const run = lane
    .run((signal) => {
      signal.addEventListener("abort", () => events.push("cancelled"));
      return takes(60);
    }, 5000)
    .catch((error) => events.push(error instanceof Late ? "told" : "wrong"));
  await pass(4.999);
  expect(events).toEqual([]);
  await pass(0.001);
  await run;
  expect(events).toEqual(["cancelled", "told"]);
});

test("S12.1 a step that works after it was given up is undone, and one in time is not", async () => {
  const lane = timed();
  const undo = vi.fn();
  await Promise.all([lane.run(() => takes(1), 5000, { undo }), pass(1)]);
  const late = expect(
    lane.run(() => takes(9), 5000, { undo }),
  ).rejects.toBeInstanceOf(Late);
  await pass(5);
  await late;
  expect(undo).not.toHaveBeenCalled();
  await pass(4);
  expect(undo).toHaveBeenCalledOnce();
});

test("a step runs only when the one before it has really ended, and never waits for ever", async () => {
  const lane = timed();
  const events: string[] = [];
  const first = lane
    .run(() => takes(12).then(() => events.push("first ended")), 5000)
    .catch(() => events.push("first given up"));
  const second = lane
    .run(async () => void events.push("second ran"), 5000)
    .catch(() => events.push("second given up"));
  await pass(10);
  await Promise.all([first, second]);
  expect(events).toEqual(["first given up", "second given up"]);
  await pass(2);
  // The second was cancelled before its turn, so it never runs.
  expect(events).toEqual(["first given up", "second given up", "first ended"]);
});

test("S12.2 leaving cancels what runs and what waits, but not erasing", async () => {
  const lane = timed();
  const events: string[] = [];
  const save = (name: string) =>
    lane
      .run(
        (signal) =>
          new Promise<void>((_, reject) => {
            events.push(`${name} began`);
            signal.addEventListener("abort", () => reject(signal.reason));
          }),
        5000,
      )
      .catch((error) => events.push(`${name} ${error.constructor.name}`));
  const saves = [save("one"), save("two")];
  await pass(1);
  lane.cancel();
  const erased = lane.run(async () => void events.push("erased"), 5000, {
    keepGoing: true,
  });
  lane.cancel();
  await Promise.all([...saves, erased]);
  expect(events.slice(0, 2)).toEqual(["one began", `one ${Cancelled.name}`]);
  expect(events.slice(2).sort()).toEqual(["erased", `two ${Cancelled.name}`]);
});

test("erasing that takes too long is told, and still goes on", async () => {
  const lane = timed();
  let erased = false;
  const told = expect(
    lane.run(() => takes(7).then(() => (erased = true)), 5000, {
      keepGoing: true,
    }),
  ).rejects.toBeInstanceOf(Late);
  await pass(5);
  await told;
  expect(erased).toBe(false);
  await pass(2);
  expect(erased).toBe(true);
});
