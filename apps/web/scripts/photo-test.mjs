// S35.8: reads the 20 photos of the printed test pages once, before any tuning, and keeps that first result.
// Give it the folder "photo-test", with answers.json, photos/1-good-light and photos/2-hurried:
//   npm run photo-test -- ../photo-test
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const [given, saveTo] = process.argv.slice(2);
if (!given)
  throw new Error('Name the folder: npm run photo-test -- "../photo-test"');
// npm starts this in another folder than the one it was typed in.
const folder = resolve(process.env.INIT_CWD ?? ".", given);
const target = saveTo
  ? resolve(process.env.INIT_CWD ?? ".", saveTo)
  : here("../../../docs/features/F2-photo-test-first-result.md");
if (existsSync(target))
  throw new Error(
    `The first result is already in ${target}. It is the honest one, so it is not replaced.`,
  );

const sets = ["1-good-light", "2-hurried"];
const photos = sets.flatMap((set) =>
  readdirSync(join(folder, "photos", set))
    .filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
    .sort()
    .map((name) => ({ set, name, path: join(folder, "photos", set, name) })),
);
// The first result is the only honest one, so it is not used up by a set that is not complete. A trial with other photos
// names its own file.
const perSet = sets.map(
  (set) => photos.filter((one) => one.set === set).length,
);
if (!saveTo && perSet.some((count) => count !== 10))
  throw new Error(
    `There have to be 10 photos in each folder, as JPEG, PNG or WebP. Found: ${sets.map((set, i) => `${perSet[i]} in ${set}`).join(", ")}. Nothing was read.`,
  );
if (!photos.length) throw new Error(`There are no photos in ${folder}.`);
const keys = JSON.parse(readFileSync(join(folder, "answers.json"), "utf8"));

const port = 4318;
const site = `http://localhost:${port}`;
const server = spawn("npx", ["next", "start", "-p", port], {
  env: { ...process.env, BILL_CHECK_TEST_BUILD: "1" },
  cwd: here(".."),
  stdio: "ignore",
  detached: true,
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (let i = 0; i < 100; i++)
    if (await fetch(site).catch(() => null)) break;
    else await new Promise((done) => setTimeout(done, 100));
  const queue = [...photos];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      const page = await browser.newPage();
      let photo;
      await page.route("**/test-photo", (route) =>
        route.fulfill({
          body: readFileSync(photo.path),
          contentType: `image/${photo.name.split(".").pop().toLowerCase().replace("jpg", "jpeg")}`,
        }),
      );
      await page.goto(`${site}/check`);
      await page.waitForFunction(() => window.testTools);
      while ((photo = queue.shift()))
        try {
          const now = photo;
          now.score = await page.evaluate(async (keys) => {
            const seen = await window.testTools.readPhoto("/test-photo", [
              "paddle",
              "tesseract",
            ]);
            const { paddle, tesseract } = seen;
            return window.testTools.scorePhoto(
              { paddle, tesseract, ink: tesseract.ink ?? null },
              keys,
            );
          }, keys);
        } catch (error) {
          photo.problem = String(error).split("\n")[0];
        }
    }),
  );
} finally {
  await browser.close();
  process.kill(-server.pid);
}

const failed = photos.filter(({ score }) => !score);
if (failed.length)
  throw new Error(
    `Nothing was saved, because these were not read:\n${failed.map(({ set, name, problem }) => `${set}/${name}: ${problem}`).join("\n")}`,
  );

const percent = (part, all) =>
  all ? `${((100 * part) / all).toFixed(1)}%` : "-";
const text = [
  "# The 20 photos, first result (S35.8)",
  "",
  `Read once on ${new Date().toISOString().slice(0, 10)}, before any tuning. Money is in paise, quantity in thousandths.`,
];
for (const set of sets) {
  const own = photos.filter((photo) => photo.set === set);
  text.push(
    "",
    `## ${set}`,
    "",
    "| Photo | Page | Look | Lines | Found | PaddleOCR right | tesseract.js right | Both agree, and right | Both agree, and wrong |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  );
  for (const { name, score } of own)
    text.push(
      `| ${name} | ${score.page} | ${score.look} | ${score.lines} | ${score.found} | ${percent(score.right.paddle, score.lines)} | ${percent(score.right.tesseract, score.lines)} | ${percent(score.right.both, score.lines)} | ${score.agreedWrong.length} |`,
    );
  const scores = own.map(({ score }) => score);
  const pages = new Set(scores.map(({ page }) => page));
  const missing = keys.filter(({ page }) => !pages.has(page));
  if (missing.length)
    text.push(
      "",
      `No photo was recognised as page ${missing.map(({ page }) => page).join(", ")}.`,
    );
}
const listed = (heading, of) => {
  const all = photos.flatMap(({ set, name, score }) =>
    of(score).map((one) => `- ${set}/${name}, ${one}`),
  );
  text.push("", `## ${heading}`, "", ...(all.length ? all : ["None."]));
};
listed("Wrong figures on which both readers agree", (s) => s.agreedWrong);
listed("The rows with a wrong sum", (s) => s.wrongSums);
writeFileSync(target, `${text.join("\n")}\n`);
console.log(`${photos.length} photos read. The result is in ${target}`);
