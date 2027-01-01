import { countsAreOn } from "@bill-check/core/record-counts";
import {
  createLimits,
  memoryCounts,
  type RecordStore,
} from "@bill-check/server";
import { localDatabase } from "@bill-check/server/local-database";
import { randomBytes } from "node:crypto";
import { join } from "node:path";

// F7 Q4: assumed. Where records are kept in local development and in the test build: a database in memory, which is
// gone when the server stops. The live site does not contain it, and keeps no record until it has a real store.

/**
 * The database takes about two seconds to start. It starts when a record is first needed, so that no other request
 * waits for it.
 */
function lazyStore(): RecordStore {
  let database: ReturnType<typeof localDatabase> | undefined;
  const store = async () =>
    (
      await (database ??= localDatabase(
        join(
          /* turbopackIgnore: true */ process.cwd(),
          "../../supabase/migrations",
        ),
      ))
    ).store;
  return {
    save: async (...of) => (await store()).save(...of),
    remove: async (...of) => (await store()).remove(...of),
    daily: async (...of) => (await store()).daily(...of),
  };
}

function open(isTest: boolean) {
  return {
    records: lazyStore(),
    counts: countsAreOn ? memoryCounts() : null,
    // The tests in a browser save far more often than one family would.
    limits: createLimits(isTest ? { save: 10_000, remove: 10_000 } : undefined),
    secret: randomBytes(32).toString("hex"),
    cronSecret: isTest ? "made-up-cron-secret" : undefined,
  };
}

let opened: ReturnType<typeof open> | undefined;
/** One database for all requests. */
export const localRecords = async (isTest: boolean) =>
  (opened ??= open(isTest));
