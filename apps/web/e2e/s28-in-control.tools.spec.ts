import type { Page } from "@playwright/test";
import { say, wording } from "@bill-check/core";
import type { Forced } from "../lib/test-tools/forced";
import type { MadeUp } from "./made-up-files";
import {
  billFile,
  force,
  goodPhotos,
  label,
  logOf,
  readBill,
  readingsOf,
} from "./bills";
import { discard, expect, heading, stored, test } from "./support";

const [photo] = goodPhotos(1) as [MadeUp];
const readings = readingsOf([photo]);
const { reading } = wording;

/** Every worker of the page, also one that a worker started by itself. */
async function workersOf(page: Page) {
  const session = await page.context().newCDPSession(page);
  const found = new Set<string>();
  const follow = (send: (method: string, params?: object) => void) =>
    send("Target.setAutoAttach", {
      autoAttach: true,
      waitForDebuggerOnStart: false,
      flatten: false,
    });
  session.on("Target.attachedToTarget", ({ sessionId, targetInfo }) => {
    found.add(targetInfo.targetId);
    follow(
      (method, params) =>
        void session
          .send("Target.sendMessageToTarget", {
            sessionId,
            message: JSON.stringify({ id: 1, method, params }),
          })
          .catch(() => {}),
    );
  });
  session.on("Target.receivedMessageFromTarget", ({ message }) => {
    const { method, params } = JSON.parse(message);
    if (method === "Target.attachedToTarget")
      found.add(params.targetInfo.targetId);
    if (method === "Target.detachedFromTarget") found.delete(params.targetId);
  });
  session.on("Target.detachedFromTarget", ({ targetId }) => {
    if (targetId) found.delete(targetId);
  });
  await session.send("Target.setAutoAttach", {
    autoAttach: true,
    waitForDebuggerOnStart: false,
    flatten: false,
  });
  return () => found.size;
}

async function nothingIsLeft(page: Page) {
  await expect(heading(page)).toHaveText(wording.start.heading);
  await expect(page.getByText(wording.erased)).toBeVisible();
  expect(page.workers()).toEqual([]);
  const all = await stored(page);
  for (const [name, rows] of Object.entries(all))
    if (name.startsWith("bill-check ")) expect(rows, name).toEqual([]);
  expect(all.sessionStorage).toEqual({});
}

type Moment = [
  name: string,
  file: MadeUp,
  forced: Forced,
  reached: (page: Page) => Promise<unknown>,
];
const logs = (word: string) => (page: Page) =>
  expect.poll(async () => (await logOf(page)).join()).toContain(word);
const moments: Moment[] = [
  [
    "the first reader",
    photo,
    { readings, readers: { paddle: "hang" } },
    logs("paddle"),
  ],
  [
    "the second reader",
    photo,
    { readings, readers: { tesseract: "hang" } },
    logs("tesseract "),
  ],
  [
    "pdf.js",
    billFile("bill-001.pdf"),
    { pdf: "no answer" },
    (page) => expect(page.getByText(say.readingPage(1, 7))).toBeVisible(),
  ],
];
for (const [name, file, forced, reached] of moments)
  test(`S28.1 discarding while ${name} works leaves nothing`, async ({
    page,
  }) => {
    await force(page, forced);
    await readBill(page, [file]);
    await reached(page);
    await discard(page);
    await nothingIsLeft(page);
  });

test("S28.1 discarding during the download stops it", async ({ page }) => {
  await force(page, { readings, download: true });
  await page.route("**/readers/*/ort.wasm", () => new Promise(() => {}));
  await readBill(page, [photo]);
  await expect(page.getByRole("progressbar")).toBeVisible();
  const failed = page.waitForEvent("requestfailed");
  await discard(page);
  expect((await failed).url()).toContain("ort.wasm");
  await nothingIsLeft(page);
});

test("S28.1 discarding while AI is asked stops the request, and a late answer changes nothing", async ({
  page,
  watch,
}) => {
  await force(page, { lacks: "no_wasm" });
  let answer = () => {};
  const late = new Promise<void>((done) => (answer = done));
  await page.route("**/api/v1/read", async (route) => {
    await late;
    await route.fulfill({ json: { page: {} } }).catch(() => {});
  });
  await readBill(page, [photo]);
  await expect(label(page, 1)).toHaveText(reading.page.helping);
  const failed = page.waitForEvent("requestfailed");
  await discard(page);
  expect((await failed).url()).toContain("/api/v1/read");
  answer();
  await nothingIsLeft(page);
  watch.sent.length = 0;
});

test("S28.1 the real readers stop too, with the worker that tesseract.js starts by itself", async ({
  page,
}, { project }) => {
  test.skip(project.name.startsWith("desktop"), "once in a run is enough");
  test.setTimeout(60_000);
  await force(page, {});
  const workers = await workersOf(page);
  await readBill(page, [photo]);
  await expect
    .poll(async () => (await logOf(page)).join(), { timeout: 40_000 })
    .toContain("tesseract ");
  // Both readers, and the one inside the second.
  expect(workers()).toBeGreaterThanOrEqual(3);
  await discard(page);
  await nothingIsLeft(page);
  await expect.poll(workers).toBe(0);
});

test("S28.3 a phone that slept for 31 minutes while reading finds everything erased", async ({
  page,
}) => {
  await page.clock.install();
  await force(page, { readings, readers: { paddle: "hang" } });
  await readBill(page, [photo]);
  await logs("paddle")(page);
  await page.clock.fastForward("31:00");
  await expect(heading(page)).toHaveText(wording.ended.heading);
  expect((await stored(page))["bill-check pages"]).toEqual([]);
});
