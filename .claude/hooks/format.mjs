// Formats the file Claude just changed. Never blocks work: `npm run check` is the real gate.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const file = JSON.parse(raw).tool_input?.file_path;
const prettier = join(root, "node_modules/prettier/bin/prettier.cjs");

if (
  file &&
  !relative(root, file).startsWith("..") &&
  existsSync(file) &&
  existsSync(prettier)
) {
  try {
    execFileSync(
      process.execPath,
      [prettier, "--write", "--ignore-unknown", file],
      { cwd: root },
    );
  } catch (error) {
    console.error(`Could not format ${file}: ${error.stderr ?? error.message}`);
    process.exit(1);
  }
}
