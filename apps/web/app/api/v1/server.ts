import type { Server } from "@bill-check/server";

// Which AI and which store of records the routes use. The live site has neither yet: there is no AI until F8, and no
// real database until the release gate, so it says that both are not available.

const live: Server = { ai: null, secret: "", now: () => Date.now() };

/** The test build and local development have made-up ones. The live build does not contain them. */
export async function server(): Promise<Server> {
  if (process.env.TEST_TOOLS === "on") {
    const { madeUpServer } = await import("./made-up-server");
    const { localRecords } = await import("./local-records");
    const local = await localRecords(true);
    // The made-up AI keeps its own secret, so that a token of either is good for both.
    return { ...local, ...madeUpServer };
  }
  if (process.env.NODE_ENV === "development") {
    const { localRecords } = await import("./local-records");
    return { ...live, ...(await localRecords(false)) };
  }
  return live;
}
