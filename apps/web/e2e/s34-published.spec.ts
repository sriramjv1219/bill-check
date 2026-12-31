import { readdirSync, readFileSync } from "node:fs";
import {
  checkScreen,
  rupees,
  runChecks,
  sayCheck,
  secondLook,
  wording,
} from "@bill-check/core";
import { billOfKey } from "../lib/test-tools/check-bills";
import { answer, billFile, takeSent } from "./bills";
import { addPages, button, expect, heading, openUpload, test } from "./support";

// What is on the live build. The test build has made-up AI and switches that force failures.

const { version, files } = JSON.parse(
  readFileSync("readers/files.json", "utf8"),
) as { version: string; files: { name: string; size: number }[] };
const folder = `/readers/${version}`;

test("S21.8 S34.7 the reading tools come from our own address, may be kept for a year, and have their licences beside them", async ({
  request,
}) => {
  for (const { name } of files) {
    const response = await request.head(`${folder}/${name}`);
    expect(response.status(), name).toBe(200);
    const headers = response.headers();
    expect(headers["cache-control"], name).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(headers["content-security-policy"], name).toContain(
      "default-src 'none'",
    );
  }
  const licences = await (await request.get(`${folder}/LICENCES.txt`)).text();
  for (const name of ["tesseract.js", "onnxruntime-web", "ppu-paddle-ocr"])
    expect(licences).toContain(name);
  expect((await request.get("/readers/pdf-6.5.438/LICENSE")).status()).toBe(
    200,
  );
});

test("S21 the download is about 20 MB, as Consent says", async ({ page }, {
  project,
}) => {
  test.skip(project.name === "desktop", "once in a run is enough");
  await page.goto("/");
  let total = 0;
  for (const { name } of files) {
    const finished = page.waitForEvent("requestfinished", (request) =>
      request.url().endsWith(name),
    );
    await page.evaluate(
      async (address) => void (await (await fetch(address)).arrayBuffer()),
      `${folder}/${name}`,
    );
    total += (await (await finished).sizes()).responseBodySize;
  }
  // Measured here: 20.7 MB. A host that compresses better sends about 1 MB less.
  expect(total / 1e6).toBeGreaterThan(18);
  expect(total / 1e6).toBeLessThan(21);
});

test("S25.10 the live build has no made-up AI, no page label and no switches", async ({
  request,
  baseURL,
}) => {
  const all = [".next/static", ".next/server"].flatMap((folder) =>
    readdirSync(folder, { recursive: true, encoding: "utf8" })
      .filter((name) => name.endsWith(".js"))
      .map((name) => readFileSync(`${folder}/${name}`, "utf8")),
  );
  expect(all.length).toBeGreaterThan(10);
  // The routes are there, which shows that this looks in the right place.
  expect(all.some((text) => text.includes("PAGE_TOO_LARGE"))).toBe(true);
  for (const word of [
    "x-made-up",
    "made-up, for tests",
    "window.forced",
    "phone-test",
  ])
    expect(all.filter((text) => text.includes(word)).length, word).toBe(0);

  for (const route of ["sessions", "allowance", "read"]) {
    const response = await request.post(`/api/v1/${route}`, {
      headers: { Origin: baseURL!, "Sec-Fetch-Site": "same-origin" },
      data: {},
    });
    expect(response.status(), route).toBe(503);
    expect((await response.json()).error.code).toBe("BUSY");
    expect(response.headers()["cache-control"]).toBe("no-store");
    expect((await request.get(`/api/v1/${route}`)).status()).toBe(405);
  }
});

test("S35 the live build has no page for the phone tests", async ({
  request,
}) => {
  expect((await request.get("/phone-test")).status()).toBe(404);
});

test("S19.5 S34.2 a PDF bill is read on the live build, and nothing is sent", async ({
  page,
}) => {
  await openUpload(page);
  await addPages(page, wording.upload.choosePdf, [billFile("bill-001.pdf")]);
  await button(page, wording.upload.read).click();
  await expect(heading(page)).toHaveText(
    sayCheck.points(runChecks(billOfKey(answer("bill-001"))).findings.length),
  );
});

test("S22.1 S34.2 a photo is read on the live build by the real readers, and nothing is sent", async ({
  page,
  baseURL,
}, { project }) => {
  test.skip(project.name === "phone", "once in a run is enough");
  test.setTimeout(90_000);
  const photo = billFile("bill-004-page-01.jpg");
  // A cookie on our address stays out of every request for a reading file.
  await page.context().addCookies([{ name: "any", value: "1", url: baseURL! }]);
  const downloads: Promise<Record<string, string>>[] = [];
  page.on("request", (request) => {
    if (request.url().includes(`${folder}/`))
      downloads.push(request.allHeaders());
  });
  let threads = 0;
  page.on("worker", (worker) => {
    if (worker.url().endsWith("ort-threads.mjs")) threads++;
  });
  await openUpload(page);
  await addPages(page, wording.upload.choosePhotos, [photo]);
  await button(page, wording.upload.read).click();
  await expect(heading(page)).toHaveText(wording.firstLook.heading, {
    timeout: 80_000,
  });
  // The first reader is one thread itself, and starts the others.
  expect(threads).toBe(3);
  await button(page, secondLook.open).click();
  await button(page, checkScreen.seeLines).click();
  // The first line of the bill, by its answer key.
  const [first] = answer("bill-004").lines;
  await expect(page.getByText(rupees(first!.amount)).first()).toBeVisible();
  await expect(page.getByText(wording.firstLook.pageNotRead)).toHaveCount(0);
  const sent = await Promise.all(downloads);
  expect(sent.length).toBeGreaterThanOrEqual(files.length);
  expect(sent.filter(({ cookie }) => cookie)).toEqual([]);
});

test("S22.1 a photo is read with 1 thread where the others do not start", async ({
  page,
  watch,
}, { project }) => {
  test.skip(project.name === "phone", "once in a run is enough");
  test.setTimeout(90_000);
  let refused = 0;
  await page.route("**/ort-threads.mjs", (route) => {
    // The download itself is right. Only starting from it does not work.
    if (route.request().resourceType() === "fetch") return route.continue();
    refused++;
    return route.fulfill({ status: 404 });
  });
  await openUpload(page);
  await addPages(page, wording.upload.choosePhotos, [
    billFile("bill-004-page-01.jpg"),
  ]);
  await button(page, wording.upload.read).click();
  await expect(heading(page)).toHaveText(wording.firstLook.heading, {
    timeout: 80_000,
  });
  const [first] = answer("bill-004").lines;
  await expect(page.getByText(rupees(first!.amount)).first()).toBeVisible();
  expect(refused).toBeGreaterThan(0);
  watch.errors.length = 0;
});

// What is missing is an error of the browser, so these tests do not use the usual watch on errors.
for (const [what, updated] of [
  ["the whole version is gone", true],
  ["only this browser cannot start it", false],
] as const)
  test(`S17.8 S25.4 a reader that does not start: ${what}`, async ({
    page,
    watch,
    baseURL,
  }, { project }) => {
    test.skip(project.name === "desktop", "once in a run is enough");
    await openUpload(page);
    await addPages(page, wording.upload.choosePhotos, [
      billFile("bill-004-page-01.jpg"),
    ]);
    const own = await page.evaluate(() =>
      [...document.scripts].map(({ src }) => src),
    );
    await page.route("**/_next/static/**", (route) =>
      updated || !own.includes(route.request().url())
        ? route.fulfill({ status: 404 })
        : route.continue(),
    );
    await button(page, wording.upload.read).click();
    if (updated)
      await expect(button(page, wording.updated)).toBeVisible({
        timeout: 20_000,
      });
    else {
      await expect(heading(page)).toHaveText(wording.nothingRead.heading, {
        timeout: 20_000,
      });
      await expect(button(page, wording.updated)).toBeHidden();
      // AI was asked instead, and nothing of the bill was sent.
      expect(takeSent(watch, baseURL!)).toEqual(["sessions"]);
    }
    watch.errors.length = 0;
  });
