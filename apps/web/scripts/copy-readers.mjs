// Copies the files of the photo readers from their pinned packages into public/readers/VERSION/, with their licences.
// Stops the build if a file is not the one in readers/files.json. The version is a hash of that list, so a changed
// file always gets a new address. "--list" writes the list again, after a package was updated on purpose.
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(app, "package.json"));
const listPath = join(app, "readers", "files.json");
const list = JSON.parse(readFileSync(listPath, "utf8"));

/** A file of our own folder, or of a package. */
const sourceOf = ({ source, file }) =>
  source === "readers"
    ? join(app, "readers", file)
    : join(packageFolder(source.replace(/@[^@]+$/, "")), file);

function packageFolder(name) {
  // Not require.resolve(name + "/package.json"): not every package allows that.
  const folder = require.resolve
    .paths(name)
    .map((path) => join(path, name))
    .find((path) => existsSync(join(path, "package.json")));
  if (!folder) throw new Error(`The package ${name} is not installed.`);
  return folder;
}

const measure = (bytes) => ({
  size: bytes.length,
  sha256: createHash("sha256").update(bytes).digest("hex"),
});

const versionOf = (files) =>
  createHash("sha256")
    .update(files.map(({ name, sha256 }) => `${name} ${sha256}\n`).join(""))
    .digest("hex")
    .slice(0, 16);

if (process.argv.includes("--list")) {
  for (const entry of list.files)
    Object.assign(entry, measure(readFileSync(sourceOf(entry))));
  list.version = versionOf(list.files);
  writeFileSync(listPath, `${JSON.stringify(list, null, 2)}\n`);
}

for (const entry of list.files) {
  const { source, name, size, sha256 } = entry;
  if (source !== "readers") {
    const [, wanted] = /@([^@]+)$/.exec(source);
    const folder = packageFolder(source.replace(/@[^@]+$/, ""));
    const { version } = JSON.parse(
      readFileSync(join(folder, "package.json"), "utf8"),
    );
    if (version !== wanted)
      throw new Error(`${source} is listed, but ${version} is installed.`);
  }
  const found = measure(readFileSync(sourceOf(entry)));
  if (found.size !== size || found.sha256 !== sha256)
    throw new Error(
      `${name} is not the file in readers/files.json. It was not published.`,
    );
}

const { version } = list;
if (version !== versionOf(list.files))
  throw new Error("readers/files.json changed without a new version.");
const readers = join(app, "public", "readers");
const target = join(readers, version);
mkdirSync(target, { recursive: true });
for (const old of readdirSync(readers))
  if (old !== version && !old.startsWith("pdf-"))
    rmSync(join(readers, old), { recursive: true });
for (const entry of list.files)
  copyFileSync(sourceOf(entry), join(target, entry.name));
writeFileSync(
  join(target, "LICENCES.txt"),
  list.licences
    .map(({ for: names, licence, ...from }) =>
      [
        `${names.join(", ")}: ${licence}`,
        "",
        readFileSync(sourceOf(from), "utf8").trim(),
      ].join("\n"),
    )
    .join(`\n\n${"-".repeat(80)}\n\n`),
);

// pdf.js asks for these only when a PDF needs them. Left out: its small JavaScript engine, because no script in a PDF
// may run, and the versions for browsers without WebAssembly.
const pdf = JSON.parse(readFileSync(join(app, "readers", "pdf.json"), "utf8"));
const pdfPackage = packageFolder("pdfjs-dist");
const installed = JSON.parse(
  readFileSync(join(pdfPackage, "package.json"), "utf8"),
);
if (installed.version !== pdf.version)
  throw new Error(
    `readers/pdf.json is for version ${pdf.version}, but ${installed.version} is installed.`,
  );
const pdfTarget = join(readers, `pdf-${pdf.version}`);
for (const [from, to] of Object.entries(pdf.folders)) {
  mkdirSync(join(pdfTarget, to), { recursive: true });
  for (const name of readdirSync(join(pdfPackage, from)))
    if (!/quickjs|nowasm/i.test(name))
      copyFileSync(join(pdfPackage, from, name), join(pdfTarget, to, name));
}
copyFileSync(join(pdfPackage, "LICENSE"), join(pdfTarget, "LICENSE"));

const total = list.files.reduce((sum, { size }) => sum + size, 0);
console.log(
  `Photo readers: ${list.files.length} files, ${(total / 1e6).toFixed(1)} MB, version ${version}.`,
);
