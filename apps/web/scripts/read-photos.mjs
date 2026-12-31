// Reads all made-up photos with the real readers, in Chrome, on the test build, and saves what they saw in
// test-bills/readings.json.gz. Run it by hand after a reader package, a model, or the tidying of pictures changed. It
// needs the bills (npm run test-bills) and a fresh test build, and takes about three minutes.
// "npm run read-photos -- photos" reads only the photo bills of F5, into photo-readings.json.gz.
// "npm run read-photos -- pages" reads only those of F4, into page-readings.json.gz.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { answers, billPath } from "../lib/test-tools/bills.ts";
import { saveReadings } from "../lib/test-tools/readings.ts";

const set = ["photos", "pages"].find((name) => process.argv.includes(name));
const port = 4319;
const site = `http://localhost:${port}`;
const server = spawn("npx", ["next", "start", "-p", port], {
  env: { ...process.env, BILL_CHECK_TEST_BUILD: "1" },
  cwd: fileURLToPath(new URL("..", import.meta.url)),
  stdio: "ignore",
  detached: true,
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (let i = 0; i < 100; i++)
    if (await fetch(site).catch(() => null)) break;
    else await new Promise((done) => setTimeout(done, 100));

  const photos = (set ? answers(set) : [...answers("60"), ...answers("more")])
    .filter(({ kind }) => kind !== "pdf")
    .flatMap(({ files }) => files);
  const queue = [...photos];
  const pages = {};
  const problems = [];
  // Each one reads with 4 threads, as the app does.
  const readers = Math.max(1, Math.floor(availableParallelism() / 4));
  await Promise.all(
    Array.from({ length: readers }, async () => {
      const page = await browser.newPage();
      page.on("request", (request) => {
        const url = request.url();
        if (!url.startsWith(site) && !url.startsWith("blob:"))
          problems.push(`asked another website: ${url}`);
      });
      let photo;
      await page.route("**/made-up-photo", (route) =>
        route.fulfill({
          body: readFileSync(billPath(photo)),
          contentType: "image/jpeg",
        }),
      );
      await page.goto(`${site}/check`);
      await page.waitForFunction(() => window.testTools);
      while ((photo = queue.shift())) {
        const name = photo;
        try {
          const found = await page.evaluate(() =>
            window.testTools.readPhoto("/made-up-photo", [
              "paddle",
              "tesseract",
            ]),
          );
          const { paddle, tesseract, paddleMs, tesseractMs } = found;
          pages[name] = {
            paddle,
            tesseract,
            ink: tesseract.ink,
            pose: tesseract.pose,
            ms: [Math.round(paddleMs), Math.round(tesseractMs)],
          };
        } catch (error) {
          problems.push(`${name}: ${error}`);
        }
      }
    }),
  );
  if (problems.length) throw new Error(problems.join("\n"));
  saveReadings(
    Object.fromEntries(photos.toSorted().map((name) => [name, pages[name]])),
    set ?? "all",
  );
  console.log(`${photos.length} photos read and saved.`);
} finally {
  await browser.close();
  process.kill(-server.pid);
}
