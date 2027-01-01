import type { RecordStore } from "./records";

// The store on a Postgres database that has our migration, through any function that can run a query.

export type Query = (
  text: string,
  values: unknown[],
) => Promise<Record<string, unknown>[]>;

export function sqlStore(query: Query): RecordStore {
  const counts = async () => {
    const [row] = await query(
      "select (select count(*) from bills)::int as bills, (select count(*) from monthly_rates)::int as rates",
      [],
    );
    return { bills: Number(row?.bills), rates: Number(row?.rates) };
  };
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
      const before = await counts();
      await query("select daily_job($1::date)", [today]);
      const after = await counts();
      // A save that arrives meanwhile can make this one too few, never anything else.
      return {
        removed: Math.max(0, before.bills - after.bills),
        added: Math.max(0, after.rates - before.rates),
      };
    },
  };
}
