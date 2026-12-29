import type { Server } from "@bill-check/server";

// Which AI the routes use. There is none until F8, so the live site says that AI is not available.

const withoutAi: Server = { ai: null, secret: "", now: () => Date.now() };

/** The test build has a made-up one. The live build does not contain it. */
export async function server(): Promise<Server> {
  if (process.env.TEST_TOOLS === "on") {
    const { madeUpServer } = await import("./made-up-server");
    return madeUpServer;
  }
  return withoutAi;
}
