import { test as base, expect, type Page } from "@playwright/test";
import { wording } from "@bill-check/core";

const { consent } = wording;

/** Every page a family can open directly. Add new pages here, so every S11 test covers them. */
export const pages = ["/", "/check", "/no-such-page"];

/** The heading on the screen, also under an open box. Next.js keeps the page before it in the document, hidden. */
export const heading = (page: Page) => page.locator("h1:visible");

export const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

export type Relationship = keyof typeof consent.relationships;

/** Opens Consent and gives a complete answer, without agreeing yet. */
export async function answerConsent(
  page: Page,
  relationship: Relationship = "self",
) {
  await page.goto("/check");
  await page.getByText(consent.relationships[relationship]).click();
  if (relationship === "minor") await page.getByText(consent.guardian).click();
  await page.getByText(consent.agreement).click();
}

export async function openMoment(page: Page, relationship?: Relationship) {
  await answerConsent(page, relationship);
  await button(page, consent.agree).click();
  await expect(heading(page)).toContainText(wording.moment.heading);
}

export async function openUpload(page: Page, relationship?: Relationship) {
  await openMoment(page, relationship);
  await button(page, wording.moment.choices.discharge).click();
  await expect(heading(page)).toHaveText(wording.upload.heading);
}

/** Discards everything in the 3 taps a family needs. */
export async function discard(page: Page) {
  await button(page, wording.menu.title).click();
  await button(page, wording.discard.action).click();
  await page
    .getByRole("dialog", { name: wording.discard.question })
    .getByRole("button", { name: wording.discard.action, exact: true })
    .click();
}

/** Moves the browser's clock past the 30 minutes, without waiting, and reloads the page. */
export async function laterReload(page: Page) {
  const time = await page.evaluate(() => Date.now());
  // One second more, because the page can still notice a scroll just after this.
  await page.clock.setFixedTime(time + (30 * 60 + 1) * 1000);
  await reload(page);
}

/** Reloads. If the page notices first that its time is over, it opens the next page itself. */
export const reload = (page: Page) =>
  page.reload().catch((error: Error) => {
    if (!/ERR_ABORTED|Not attached/.test(error.message)) throw error;
  });

/** What is stored, without the time of the last use, which every tap changes. */
export const storedWithoutTime = async (page: Page) =>
  JSON.stringify(await stored(page)).replace(/seen\\*":\d+/g, "seen");

/** Takes away what a browser needs to lock a check. */
export const breakLock = (page: Page) =>
  page.addInitScript(() => {
    Object.defineProperty(Crypto.prototype, "subtle", { value: undefined });
  });

/** Every F1 screen, and how to reach it. Tests that apply to all screens use this list. */
export const screens: Record<string, (page: Page) => Promise<unknown>> = {
  Start: (page) => page.goto("/"),
  Consent: (page) => page.goto("/check"),
  "Consent with a message": async (page) => {
    await page.goto("/check");
    await page.getByText(consent.relationships.minor).click();
    await button(page, consent.agree).click();
  },
  "Consent in a browser that cannot lock": async (page) => {
    await breakLock(page);
    await answerConsent(page);
    await button(page, consent.agree).click();
    await expect(page.getByText(consent.problems.lock)).toBeVisible();
  },
  Declined: async (page) => {
    await page.goto("/check");
    await button(page, consent.decline).click();
    await expect(heading(page)).toHaveText(wording.declined.heading);
  },
  Moment: (page) => openMoment(page),
  "Moment after a death": (page) => openMoment(page, "passed"),
  "Add the bill": (page) => openUpload(page),
  "the end of a session": async (page) => {
    await openMoment(page);
    await laterReload(page);
    await expect(heading(page)).toHaveText(wording.ended.heading);
  },
  "Start after discarding": async (page) => {
    await openUpload(page);
    await discard(page);
    await expect(page.getByText(wording.erased)).toBeVisible();
  },
  "the idle warning": async (page) => {
    await page.clock.install();
    await openUpload(page);
    await page.clock.fastForward("25:00");
    await expect(
      page.getByRole("dialog", { name: wording.idle.heading }),
    ).toBeVisible();
  },
  "the open Menu": async (page) => {
    await openMoment(page);
    await button(page, wording.menu.title).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  },
  "How this works": async (page) => {
    await page.goto("/");
    await button(page, wording.menu.title).click();
    await button(page, wording.menu.howThisWorks.title).click();
  },
  "the question before discarding": async (page) => {
    await openUpload(page);
    await button(page, wording.menu.title).click();
    await button(page, wording.discard.action).click();
  },
  "the unknown page": (page) => page.goto("/no-such-page"),
};

/** Everything the browser keeps for the site. Saved bytes are shown as letters, so a search finds any text. */
export const stored = (page: Page) =>
  page.evaluate(async () => {
    const letters = (value: unknown): unknown => {
      if (value instanceof ArrayBuffer || ArrayBuffer.isView(value))
        return new TextDecoder("latin1").decode(value);
      if (value && typeof value === "object")
        return Object.fromEntries(
          Object.entries(value).map(([key, part]) => [key, letters(part)]),
        );
      return value;
    };
    const all: Record<string, unknown> = {
      cookies: document.cookie,
      localStorage: { ...localStorage },
      sessionStorage: { ...sessionStorage },
      caches: await caches.keys(),
    };
    for (const { name } of await indexedDB.databases()) {
      const open = indexedDB.open(name!);
      await new Promise((done) => (open.onsuccess = done));
      const db = open.result;
      for (const store of db.objectStoreNames) {
        const read = db.transaction(store).objectStore(store).getAll();
        await new Promise((done) => (read.onsuccess = done));
        all[`${name} ${store}`] = read.result.map(letters);
      }
      db.close();
    }
    return all;
  });

export const nothingStored = {
  cookies: "",
  localStorage: {},
  sessionStorage: {},
  caches: [],
};

/** Fails any test that causes a console error, a request to another website, or one that carries anything. */
export const test = base.extend<{
  watch: { errors: string[]; outside: string[]; sent: string[] };
}>({
  watch: [
    async ({ context, baseURL }, use) => {
      const watch = {
        errors: [] as string[],
        outside: [] as string[],
        sent: [] as string[],
      };
      context.on("console", (message) => {
        // The browser always reports a page sent with status 404. The unknown page is one on purpose.
        const expected =
          message.location().url === `${baseURL}/no-such-page` &&
          message.text().includes("status of 404");
        if (message.type() === "error" && !expected)
          watch.errors.push(message.text());
      });
      context.on("weberror", (error) =>
        watch.errors.push(error.error().message),
      );
      context.on("request", (request) => {
        const { origin, protocol, searchParams } = new URL(request.url());
        if (!protocol.startsWith("http")) return;
        if (origin !== baseURL) watch.outside.push(request.url());
        // Next.js adds _rsc to its own page requests, and a version to the address of the icon.
        searchParams.delete("_rsc");
        if (/\/icon\.svg\?icon\.\w+\.svg$/.test(request.url())) return;
        if (
          request.method() !== "GET" ||
          request.postData() ||
          searchParams.size
        )
          watch.sent.push(`${request.method()} ${request.url()}`);
      });
      await use(watch);
      expect(watch.errors, "console errors").toEqual([]);
      expect(watch.outside, "requests to other websites").toEqual([]);
      expect(watch.sent, "requests that carry something").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
