import { expect, test, vi } from "vitest";
import { createWork, Stopped } from "./work";

test("a job gives its result, or its error", async () => {
  const work = createWork(() => {});
  expect(await work.run(async () => 5)).toBe(5);
  await expect(
    work.run(() => Promise.reject(new Error("no signal"))),
  ).rejects.toThrow("no signal");
});

test("S9.5 a job tells when it starts, gets further and ends", async () => {
  const onProgress = vi.fn();
  const work = createWork(onProgress);
  await work.run(async (_, progress) => {
    expect(onProgress).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    progress();
    expect(onProgress).toHaveBeenCalledTimes(2);
  });
  expect(onProgress).toHaveBeenCalledTimes(3);
});

test("S8.7 stopping ends every job at once, and a late result or progress is thrown away", async () => {
  const onProgress = vi.fn();
  const work = createWork(onProgress);
  const told: string[] = [];
  let answer: (value: string) => void = () => {};
  let late = () => {};
  const listens = work.run(
    (signal) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => {
          told.push("worker ended");
          reject(new Error("aborted"));
        });
      }),
  );
  const ignores = work.run((_, progress) => {
    late = progress;
    return new Promise<string>((done) => (answer = done));
  });
  onProgress.mockClear();
  work.stop();
  expect(told).toEqual(["worker ended"]);
  await expect(listens).rejects.toThrow(Stopped);
  answer("late");
  late();
  await expect(ignores).rejects.toThrow(Stopped);
  expect(onProgress).not.toHaveBeenCalled();
  work.stop(); // nothing left to stop
});
