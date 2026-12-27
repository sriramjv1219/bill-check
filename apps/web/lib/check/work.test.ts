import { expect, test } from "vitest";
import { createWork, Stopped } from "./work";

test("a job gives its result, or its error, and is then no longer running", async () => {
  const work = createWork();
  const job = work.run(async () => 5);
  expect(work.isRunning()).toBe(true);
  expect(await job).toBe(5);
  await expect(
    work.run(() => Promise.reject(new Error("no signal"))),
  ).rejects.toThrow("no signal");
  expect(work.isRunning()).toBe(false);
});

test("S8.7 stopping ends every job at once, and a late result is thrown away", async () => {
  const work = createWork();
  const told: string[] = [];
  let answer: (value: string) => void = () => {};
  const listens = work.run(
    (signal) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => {
          told.push("worker ended");
          reject(new Error("aborted"));
        });
      }),
  );
  const ignores = work.run(
    () => new Promise<string>((done) => (answer = done)),
  );
  work.stop();
  expect(told).toEqual(["worker ended"]);
  expect(work.isRunning()).toBe(false);
  await expect(listens).rejects.toThrow(Stopped);
  answer("late");
  await expect(ignores).rejects.toThrow(Stopped);
  work.stop(); // nothing left to stop
});
