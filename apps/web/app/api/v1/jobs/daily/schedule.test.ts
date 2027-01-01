import { expect, test } from "vitest";
import settings from "../../../../../vercel.json" with { type: "json" };

// F7 Q14: the founder chose Vercel's `schedules` setting, on 1 January 2027.
test("S82.1 the job is started once a day, between 1:30 and 2:30 am in India", () => {
  expect(settings.schedules).toEqual({
    "daily-records": {
      schedule: "0 20 * * *",
      path: "/api/v1/jobs/daily",
      requestMethod: "GET",
    },
  });
  // Both settings together would run the job twice.
  expect(settings).not.toHaveProperty("crons");
});
