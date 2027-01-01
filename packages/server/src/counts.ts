import {
  countNames,
  countStages,
  mostCount,
  type CountStage,
  type Counts,
} from "@bill-check/core/record-counts";
import { Refusal } from "./errors";

// F7 S84: anonymous counts, added up for each day.

/**
 * Where counts are added up. The live one comes with the store of F8. A store keeps daily totals, and of a session only
 * which stages it has sent, never its numbers.
 */
export type CountStore = {
  /** Does nothing if this session has sent this stage before. */
  add: (
    session: string,
    stage: CountStage,
    counts: Counts,
    day: string,
  ) => Promise<void>;
  /** One call of the AI, by why it was asked. */
  call: (name: string, day: string) => Promise<void>;
};

/** Counts that are gone when the server stops, for tests and for development. */
export function memoryCounts() {
  const sent = new Set<string>();
  const totals: Record<string, number> = {};
  const addUp = (name: string, day: string, by: number) => {
    totals[`${day} ${name}`] = (totals[`${day} ${name}`] ?? 0) + by;
  };
  return {
    totals,
    add: async (session, stage, counts, day) => {
      if (sent.has(`${session} ${stage}`)) return;
      sent.add(`${session} ${stage}`);
      for (const [name, by] of Object.entries(counts)) addUp(name, day, by);
    },
    call: async (name, day) => addUp(name, day, 1),
  } satisfies CountStore & { totals: Record<string, number> };
}

/** Takes only the names of the list, each with a whole number. */
export function toCounts(body: Record<string, unknown>) {
  const { stage, counts } = body;
  const known = countStages.find((one) => one === stage);
  if (!known || typeof counts !== "object" || !counts || Array.isArray(counts))
    throw new Refusal("BAD_REQUEST");
  const entries = Object.entries(counts as Record<string, unknown>);
  const isRight = ([name, by]: [string, unknown]) =>
    countNames.has(name) &&
    Number.isInteger(by) &&
    (by as number) >= 0 &&
    (by as number) <= mostCount;
  if (!entries.every(isRight)) throw new Refusal("BAD_REQUEST");
  return { stage: known, counts: Object.fromEntries(entries) as Counts };
}
