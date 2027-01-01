import { handleDaily } from "@bill-check/server";
import { connection } from "next/server";
import { server } from "../../server";

// Vercel starts it once a day, see vercel.json.
export const GET = async (request: Request) => {
  // Never answered while the site is built: a job that was done then would never be done again.
  await connection();
  return handleDaily(request, await server());
};
