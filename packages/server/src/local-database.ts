import { PGlite } from "@electric-sql/pglite";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { sqlStore } from "./sql-store";

// A database of our own migrations inside Node, for tests and local development. It is in memory, so it is gone when
// the process ends. The live site never loads this file.

/**
 * The roles of Supabase, with its defaults, so that what the migration takes away and what it has to grant are really
 * tried. A new project gives its server role no access to a new table (Supabase changelog 45329).
 */
const likeSupabase = `
  create role anon; create role authenticated; create role service_role bypassrls;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`;

export async function localDatabase(migrations: string) {
  const db = new PGlite();
  await db.exec(likeSupabase);
  for (const name of (await readdir(migrations)).sort())
    await db.exec(await readFile(join(migrations, name), "utf8"));
  // The server works as Supabase's own server role does.
  await db.exec("set role service_role");
  const store = sqlStore(
    async (text, values) =>
      (await db.query<Record<string, unknown>>(text, values)).rows,
  );
  return { db, store };
}
