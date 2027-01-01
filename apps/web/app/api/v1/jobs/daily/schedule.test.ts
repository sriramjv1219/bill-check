import { expect, test } from "vitest";
import settings from "../../../../../vercel.json" with { type: "json" };

// F7 Q14: assumed.
test("S82.1 the job is started once a day, between 1:30 and 2:30 am in India", () => {
  expect(settings.crons).toEqual([
    { path: "/api/v1/jobs/daily", schedule: "0 20 * * *" },
  ]);
});
