// F6 S72.1: copies the font of the papers, with its licence, from its pinned package into public/papers/, so that it
// is served from our own site.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const name = "@expo-google-fonts/noto-sans";
const from = createRequire(join(app, "package.json"))
  .resolve.paths(name)
  .map((path) => join(path, name));
const to = join(app, "public", "papers");
const files = {
  "regular.ttf": "400Regular/NotoSans_400Regular.ttf",
  "bold.ttf": "700Bold/NotoSans_700Bold.ttf",
  "LICENSE_FONT.txt": "LICENSE_FONT",
};

mkdirSync(to, { recursive: true });
const folder = from.find((path) => existsSync(path));
if (!folder) throw new Error(`The package ${name} is not installed.`);
for (const [copy, file] of Object.entries(files))
  copyFileSync(join(folder, file), join(to, copy));
