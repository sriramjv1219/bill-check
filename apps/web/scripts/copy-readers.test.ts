import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";
import packages from "@/package.json";
import list from "@/readers/files.json";
import pdf from "@/readers/pdf.json";
import { repository } from "@/lib/test-tools/bills";

// S34.5: only the listed files are published. The script runs on a small copy of the app, so that nothing is changed.

const cache = join(repository, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const copies = mkdtempSync(join(cache, "copy-readers-"));
afterAll(() => rmSync(copies, { recursive: true }));

function publish(name: string, change: (app: string) => void = () => {}) {
  const app = join(copies, name);
  mkdirSync(join(app, "scripts"), { recursive: true });
  copyFileSync("scripts/copy-readers.mjs", join(app, "scripts", "copy.mjs"));
  copyFileSync("package.json", join(app, "package.json"));
  cpSync("readers", join(app, "readers"), { recursive: true });
  change(app);
  execFileSync(process.execPath, [join(app, "scripts", "copy.mjs")], {
    stdio: "pipe",
  });
  return (file: string) =>
    existsSync(join(app, "public", "readers", list.version, file));
}
const changeList = (app: string, from: string, to: string) => {
  const path = join(app, "readers", "files.json");
  const text = readFileSync(path, "utf8");
  expect(text).toContain(from);
  writeFileSync(path, text.replace(from, to));
};

test("S34.5 every reader file is listed with its size, SHA-256, source and licence", () => {
  expect(list.files.length).toBeGreaterThan(5);
  for (const file of list.files) {
    expect(file.size, file.name).toBeGreaterThan(0);
    expect(file.sha256, file.name).toMatch(/^[0-9a-f]{64}$/);
    expect(file.source, file.name).toMatch(/^(readers|.+@\d+\.\d+\.\d+)$/);
    expect(file.licence, file.name).toBeTruthy();
  }
});

test("S34.5 the packages of the readers have one exact version", () => {
  const all: Record<string, string> = packages.dependencies;
  for (const name of [
    "pdfjs-dist",
    "ppu-paddle-ocr",
    "onnxruntime-web",
    "tesseract.js",
  ])
    expect(all[name], name).toMatch(/^\d+\.\d+\.\d+$/);
  expect(all["pdfjs-dist"]).toBe(pdf.version);
});

test("S34.5 S34.7 the listed files are published, with their licences", () => {
  const isThere = publish("right");
  for (const { name } of list.files) expect(isThere(name), name).toBe(true);
  expect(isThere("LICENCES.txt")).toBe(true);
});

const [first] = list.files;
test.each([
  [
    "a file with another SHA-256",
    (app: string) => changeList(app, first!.sha256, "0".repeat(64)),
    /is not the file in readers\/files\.json/,
  ],
  [
    "another version of a package",
    (app: string) =>
      changeList(app, first!.source, first!.source.replace(/@.+$/, "@0.0.1")),
    /is listed, but .+ is installed/,
  ],
  [
    "a new list without a new version",
    (app: string) => changeList(app, list.version, "0".repeat(16)),
    /changed without a new version/,
  ],
])("S34.5 %s stops the build", (name, change, message) => {
  expect(() => publish(name, change)).toThrow(message);
});
