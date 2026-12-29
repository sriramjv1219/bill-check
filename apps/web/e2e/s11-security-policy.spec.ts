import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import type { Page } from "@playwright/test";
import { expect, pages, test } from "./support";

const openCv = createRequire(`${process.cwd()}/`).resolve(
  "@techstark/opencv-js",
);
const isTestBuild = (baseURL: string) => baseURL.endsWith(":4311");
const builtFiles = (baseURL: string) =>
  readdirSync(`${isTestBuild(baseURL) ? ".next-test" : ".next"}/static`, {
    recursive: true,
    encoding: "utf8",
  });

/** The built scripts that contain a word. */
const filesWith = (baseURL: string, word: string) => {
  const folder = `${isTestBuild(baseURL) ? ".next-test" : ".next"}/static`;
  return builtFiles(baseURL).filter(
    (file) =>
      file.endsWith(".js") &&
      readFileSync(`${folder}/${file}`, "utf8").includes(word),
  );
};

/** True once React has taken over the page, so its own scripts really ran. */
const pageIsRunning = (page: Page) =>
  page.waitForFunction(() =>
    Object.keys(document.querySelector("h1") ?? {}).some((key) =>
      key.startsWith("__react"),
    ),
  );

for (const path of pages) {
  test(`S11.1 S11.4 ${path} runs, with no errors and only our own requests`, async ({
    page,
    watch,
  }) => {
    await page.goto(path, { waitUntil: "networkidle" });
    await pageIsRunning(page);
    expect(watch).toEqual({ errors: [], outside: [], sent: [] });
  });

  test(`S11.2 ${path} refuses scripts that are not ours`, async ({
    page,
    baseURL,
    watch,
  }) => {
    // One script is planted in the page as it arrives, as an attacker or a changed page would.
    await page.route(baseURL + path, async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        "</head>",
        "<script>window.planted = 'arrived'</script></head>",
      );
      await route.fulfill({ response, body });
    });
    await page.goto(path);
    await pageIsRunning(page);

    // Two more are added while the page is open: text, and a file from another website.
    const refused = await page.evaluate(async () => {
      const found: string[] = [];
      document.addEventListener("securitypolicyviolation", (event) =>
        found.push(`${event.effectiveDirective} ${event.blockedURI}`),
      );
      const inline = document.createElement("script");
      inline.textContent = "window.planted = 'inline'";
      const outside = document.createElement("script");
      outside.src = "https://outside.test/planted.js";
      document.body.append(inline, outside);
      await new Promise((done) => setTimeout(done, 200));
      return found;
    });
    expect(refused).toEqual([
      "script-src-elem inline",
      "script-src-elem https://outside.test/planted.js",
    ]);
    expect(
      await page.evaluate(() => (window as { planted?: string }).planted),
    ).toBeUndefined();

    // The browser reports the three refusals as errors. Nothing else may go wrong.
    expect(watch.errors).toHaveLength(3);
    for (const error of watch.errors)
      expect(error).toContain("Content Security Policy");
    watch.errors.length = 0;
    // The address was asked for, but the browser stopped it before it left.
    expect(watch.outside.filter((url) => !url.includes("planted.js"))).toEqual(
      [],
    );
    watch.outside.length = 0;
  });

  test(`S11.3 ${path} cannot be shown inside another website`, async ({
    page,
    baseURL,
    watch,
  }) => {
    // Two small websites: one shows other pages inside its own, and one has no protection.
    const outer = createServer((request, response) => {
      const inner = new URL(request.url!, "http://x").searchParams.get("show");
      response.setHeader("Content-Type", "text/html");
      response.end(
        inner ? `<iframe src="${inner}"></iframe>` : "<p>unprotected</p>",
      );
    });
    await new Promise<void>((ready) => outer.listen(0, "127.0.0.1", ready));
    const address = `http://127.0.0.1:${(outer.address() as AddressInfo).port}`;
    const show = (url: string) =>
      page.goto(`${address}/?show=${encodeURIComponent(url)}`);
    try {
      await show(`${address}/`);
      await expect(
        page.frameLocator("iframe").getByText("unprotected"),
      ).toBeVisible();
      expect(watch.errors).toEqual([]);

      await show(baseURL + path);
      await expect.poll(() => watch.errors.length).toBeGreaterThan(0);
      expect(watch.errors.join()).toContain(
        `Framing '${baseURL}/' violates the following Content Security Policy directive: "frame-ancestors 'none'"`,
      );
      await expect
        .poll(() => page.frames()[1]!.url())
        .toBe("chrome-error://chromewebdata/");
    } finally {
      outer.closeAllConnections();
      outer.close();
    }
    watch.errors.length = 0;
    // The two small websites.
    watch.outside.length = 0;
    watch.sent.length = 0;
  });

  test(`S11.2 ${path} is sent with a policy that has no shortcuts`, async ({
    request,
  }) => {
    const response = await request.get(path);
    const headers = response.headers();
    const policy = headers["content-security-policy"] ?? "";
    expect(policy).toContain("default-src 'none'");
    expect(policy).toMatch(/script-src 'self' 'sha256-/);
    expect(policy).toContain("connect-src 'self'");
    expect(policy).toContain("form-action 'self'");
    expect(policy).not.toMatch(
      /unsafe-inline|unsafe-eval|unsafe-hashes|ADDED-AFTER-BUILD|https?:|data:|\*/,
    );
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(headers["cross-origin-embedder-policy"]).toBe("require-corp");
  });
}

test("S11.6 every script is sent with its own protection rules", async ({
  request,
  baseURL,
}) => {
  const scripts = builtFiles(baseURL!).filter((file) => file.endsWith(".js"));
  expect(scripts.length).toBeGreaterThan(5);
  const policies = await Promise.all(
    scripts.map(async (file) => {
      const response = await request.get(`/_next/static/${file}`);
      expect(response.status(), file).toBe(200);
      const headers = response.headers();
      return `${headers["content-security-policy"] ?? `none: ${file}`} | ${headers["cross-origin-embedder-policy"]}`;
    }),
  );
  expect([...new Set(policies)]).toEqual([
    "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' | require-corp",
  ]);
});

test("S11.7 a WebAssembly worker starts, and can reach only our own site", async ({
  page,
  baseURL,
  watch,
}) => {
  test.skip(!isTestBuild(baseURL!), "the live build has no test worker");
  const workers: string[] = [];
  page.on("worker", (worker) => workers.push(worker.url()));
  await page.goto("/");
  await page.waitForFunction(() => window.testTools);
  const result = await page.evaluate(() =>
    window.testTools!.runWasmWorker("https://outside.test/"),
  );
  expect(result).toEqual({
    sum: 5,
    textAsCode: "EvalError",
    outside: "TypeError",
    own: "allowed",
    refused: ["script-src", "connect-src"],
  });
  expect(workers).toHaveLength(1);
  expect(workers[0]).toContain(`${baseURL}/_next/static/`);

  // The browser reports the two refusals as errors.
  for (const error of watch.errors)
    expect(error).toMatch(/Content Security Policy/);
  watch.errors.length = 0;
  watch.outside.length = 0;
});

test("S11.7 a worker made from text is refused", async ({ page, watch }) => {
  await page.goto("/");
  const refused = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener("securitypolicyviolation", (event) =>
          resolve(`${event.effectiveDirective} ${event.blockedURI}`),
        );
        const address = URL.createObjectURL(new Blob(["postMessage('ran')"]));
        try {
          new Worker(address).onmessage = () => resolve("ran");
        } catch {
          // Some browsers throw as well as reporting the refusal.
        }
      }),
  );
  expect(refused).toBe("worker-src blob");
  watch.errors.length = 0;
});

test("S11.6 the live build does not contain the test tools", async ({
  page,
  baseURL,
}) => {
  const testBuild = isTestBuild(baseURL!);
  await page.goto("/", { waitUntil: "networkidle" });
  expect(await page.evaluate(() => "testTools" in window)).toBe(testBuild);
  expect(filesWith(baseURL!, "testTools").length > 0).toBe(testBuild);
});

test("S34.6 the viewer and the script sandbox of pdf.js are not on the site", ({
  baseURL,
}) => {
  // Its core is there, which shows that this looks in the right place.
  expect(filesWith(baseURL!, "GetDocRequest")).not.toEqual([]);
  for (const word of ["quickjs", "pdf.sandbox", "PDFViewerApplication"])
    expect(filesWith(baseURL!, word), word).toEqual([]);
});

test("S34.6 OpenCV and the native picture program are not on the site", ({
  baseURL,
}) => {
  // Our packages name them, but the programs are not there. This is a function that only OpenCV itself has.
  expect(readFileSync(openCv, "utf8")).toContain("findContours");
  expect(filesWith(baseURL!, "findContours")).toEqual([]);
  const published = readdirSync("public", {
    recursive: true,
    encoding: "utf8",
  });
  expect(published).not.toEqual([]);
  expect(
    [...builtFiles(baseURL!), ...published].filter((file) =>
      /\.node$|opencv|napi|skia/i.test(file),
    ),
  ).toEqual([]);
});

test("S11.4 Reload works on the page Next.js shows when the server crashes", async ({
  page,
  baseURL,
  watch,
}) => {
  const address = `${baseURL}/_global-error`;
  await page.goto(address);
  const again = page.waitForRequest(
    (request) => request.isNavigationRequest(),
    { timeout: 5000 },
  );
  await page.getByRole("button", { name: "Reload" }).click();
  expect((await again).url().replace(/\?$/, "")).toBe(address);
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();

  // The page's own inline styles are refused, and its status is 500. Reloading must not be refused.
  expect(watch.errors.filter((error) => error.includes("form-action"))).toEqual(
    [],
  );
  watch.errors.length = 0;
});

test("S11.2 a form cannot be sent to another website", async ({
  page,
  watch,
}) => {
  await page.goto("/");
  const refused = await page.evaluate(
    () =>
      new Promise((resolve) => {
        document.addEventListener("securitypolicyviolation", (event) =>
          resolve(event.effectiveDirective),
        );
        const form = document.createElement("form");
        form.action = "https://outside.test/";
        document.body.append(form);
        form.submit();
      }),
  );
  expect(refused).toBe("form-action");
  expect(watch.outside).toEqual([]);
  watch.errors.length = 0;
});
