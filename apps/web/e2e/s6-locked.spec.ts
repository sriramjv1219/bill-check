import type { Page } from "@playwright/test";
import { wording } from "@bill-check/core";
import {
  answerConsent,
  breakLock,
  button,
  expect,
  heading,
  nothingStored,
  openMoment,
  stored,
  test,
} from "./support";

const { consent } = wording;

test("S6.1 answers are not saved before the family agrees", async ({
  page,
}) => {
  await answerConsent(page, "minor");
  expect(await stored(page)).toEqual(nothingStored);
});

test("S6.2 S6.6 saved answers cannot be read, and nothing identifies the family or phone", async ({
  page,
  context,
  watch,
}) => {
  await openMoment(page, "minor");
  const all = await stored(page);
  expect(Object.keys(all)).toEqual([
    "cookies",
    "localStorage",
    "sessionStorage",
    "caches",
    "bill-check checks",
    "bill-check files",
    "bill-check pages",
    "bill-check readings",
  ]);
  const text = JSON.stringify(all);
  for (const word of ["minor", "relationship", "guardian", "agreement"])
    expect(text).not.toContain(word);

  // Only a random name, two times, and locked data. The key is in this tab alone.
  const [saved] = all["bill-check checks"] as Record<string, unknown>[];
  expect(Object.keys(saved!).sort()).toEqual([
    "data",
    "id",
    "iv",
    "made",
    "seen",
  ]);
  expect(saved!.id).toMatch(/^[0-9a-f-]{36}$/);
  const tab = JSON.parse(
    (all.sessionStorage as Record<string, string>)["bill-check"]!,
  );
  expect(tab).toEqual({
    id: saved!.id,
    key: expect.stringMatching(/^[\w-]{43}$/),
    seen: expect.any(Number),
  });

  expect(await context.cookies()).toEqual([]);
  expect({
    ...all,
    "bill-check checks": 0,
    "bill-check files": 0,
    "bill-check pages": 0,
  }).toEqual({
    ...nothingStored,
    sessionStorage: all.sessionStorage,
    "bill-check checks": 0,
    "bill-check files": 0,
    "bill-check pages": 0,
    "bill-check readings": [],
  });
  expect(watch.sent).toEqual([]);
});

const broken: Record<string, (page: Page) => Promise<unknown>> = {
  "has no encryption": breakLock,
  "refuses its database": (page) =>
    page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException("refused", "SecurityError");
      };
    }),
  "is full": (page) =>
    page.addInitScript(() => {
      IDBObjectStore.prototype.add = () => {
        throw new DOMException("full", "QuotaExceededError");
      };
    }),
  "refuses to keep the key": (page) =>
    page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("full", "QuotaExceededError");
      };
    }),
};

for (const [name, breakIt] of Object.entries(broken))
  test(`S6.7 a browser that ${name} is told to use another, and keeps nothing`, async ({
    page,
  }) => {
    await breakIt(page);
    await answerConsent(page);
    await button(page, consent.agree).click();
    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toHaveText(consent.problems.lock);
    await expect(alert).toBeInViewport({ ratio: 1 });
    await expect(heading(page)).toHaveText(consent.heading);
    const all = await stored(page).catch(() => nothingStored);
    expect({ ...nothingStored, ...all }).toMatchObject(nothingStored);
    expect(all).not.toMatchObject({ "bill-check checks": [{}] });
  });
