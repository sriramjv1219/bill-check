import type { RecordStore } from "./records";

// The store on a Postgres database that has our migration, through any function that can run a query.

export type Query = (
  text: string,
  values: unknown[],
) => Promise<Record<string, unknown>[]>;

export function sqlStore(query: Query): RecordStore {
  return {
    async save(record, savedOn) {
      const [row] = await query("select save_bill($1::jsonb) as saved", [
        JSON.stringify({ ...record, saved_on: savedOn }),
      ]);
      return row?.saved === true;
    },
    async remove(codeHash) {
      const [row] = await query("select delete_bill($1) as deleted", [
        codeHash,
      ]);
      return row?.deleted === true;
    },
    async daily(today) {
      await query("select daily_job($1::date)", [today]);
    },
  };
}
