import { expect, test, vi } from "vitest";
import { localRecords } from "./local-records";

const opened = vi.hoisted(() =>
  vi.fn(async () => ({ store: { remove: async () => false } })),
);
vi.mock("@bill-check/server/local-database", () => ({
  localDatabase: opened,
}));

test("S85.3 a request that needs no record does not wait for the test database", async () => {
  const { records } = await localRecords(false);
  expect(opened).not.toHaveBeenCalled();
  await records.remove("0".repeat(64));
  await records.remove("0".repeat(64));
  expect(opened).toHaveBeenCalledTimes(1);
});
