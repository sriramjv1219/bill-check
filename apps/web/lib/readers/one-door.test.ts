import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const web = fileURLToPath(new URL("../..", import.meta.url));
const code = ["app", "components", "lib"]
  .flatMap((folder) =>
    readdirSync(join(web, folder), { recursive: true, encoding: "utf8" }).map(
      (name) => `${folder}/${name}`,
    ),
  )
  .filter((name) => /\.tsx?$/.test(name))
  .filter((name) => !/\.test\.|test-tools|made-up/.test(name))
  .map((name) => ({ name, text: readFileSync(join(web, name), "utf8") }));

const filesWith = (pattern: RegExp) =>
  code.filter(({ text }) => pattern.test(text)).map(({ name }) => name);

test("S25.1 only run-page.ts starts a reader, and only the steps of nextReading are followed", () => {
  expect(filesWith(/\.startReader\(/)).toEqual(["lib/readers/run-page.ts"]);
  expect(filesWith(/createPageRunner\(/).sort()).toEqual([
    "lib/readers/run-bill.ts",
    "lib/readers/run-page.ts",
  ]);
  // Only run-bill.ts asks what comes next, and nobody makes up a step.
  expect(filesWith(/\bnextFor\(/)).toEqual(["lib/readers/run-bill.ts"]);
  expect(filesWith(/\bnextReading\(/)).toEqual([]);
});

test("S28.5 a reader never gets the key, the token or the locked storage", () => {
  const workers = code.filter(({ name }) => name.endsWith("worker.ts"));
  expect(workers.length).toBeGreaterThan(2);
  for (const { name, text } of workers) {
    expect(text, name).not.toMatch(/sessionStorage|indexedDB|\btoken\b/i);
    expect(text, name).not.toMatch(/import (?!type)[^;]*(vault|store|tab)"/);
  }
});
