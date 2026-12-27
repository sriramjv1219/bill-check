import { test as base, expect } from "@playwright/test";

/** Every page a family can open directly. Add new pages here, so every S11 test covers them. */
export const pages = ["/", "/check", "/no-such-page"];

/** Fails any test that causes a console error or a request to another website. */
export const test = base.extend<{
  watch: { errors: string[]; outside: string[] };
}>({
  watch: [
    async ({ page, baseURL }, use) => {
      const watch = { errors: [] as string[], outside: [] as string[] };
      page.on("console", (message) => {
        // The browser always reports a page sent with status 404. The unknown page is one on purpose.
        const expected =
          message.location().url === `${baseURL}/no-such-page` &&
          message.text().includes("status of 404");
        if (message.type() === "error" && !expected)
          watch.errors.push(message.text());
      });
      page.on("pageerror", (error) => watch.errors.push(error.message));
      page.on("request", (request) => {
        const { origin, protocol } = new URL(request.url());
        if (protocol.startsWith("http") && origin !== baseURL)
          watch.outside.push(request.url());
      });
      await use(watch);
      expect(watch.errors, "console errors").toEqual([]);
      expect(watch.outside, "requests to other websites").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
