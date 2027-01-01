import { expect, test, vi } from "vitest";
import { POST as allowance } from "./allowance/route";
import { GET as daily } from "./jobs/daily/route";
import { POST as remove } from "./records/delete/route";
import { POST as save } from "./records/route";
import { POST as read } from "./read/route";
import { POST as sessions } from "./sessions/route";

const ask = (headers: Record<string, string>) =>
  new Request("http://localhost/api/v1/read", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: "{}",
  });

test("S25.10 every route of the live site says that AI is not available", async () => {
  for (const route of [sessions, allowance, read]) {
    const reply = await route(ask({ "Sec-Fetch-Site": "same-origin" }));
    expect(reply.status).toBe(503);
    expect(await reply.json()).toEqual({
      error: { code: "BUSY", retryAfterSeconds: 3600 },
    });
  }
});

// Outside a running Next.js server there is no request to wait for.
vi.mock("next/server", () => ({ connection: async () => {} }));

test("S80.1 S82.2 the live site keeps no record yet, and says so", async () => {
  for (const route of [save, remove, daily]) {
    const reply = await route(ask({ "Sec-Fetch-Site": "same-origin" }));
    expect(reply.status).toBe(503);
    expect(await reply.json()).toEqual({
      error: { code: "BUSY", retryAfterSeconds: 3600 },
    });
  }
});
