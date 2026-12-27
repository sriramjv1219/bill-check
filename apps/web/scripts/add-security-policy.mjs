// Runs after `next build`. Lists every inline script and style of the built pages, by hash, in the
// security policy that the site sends. Stops the build if a page is not built ahead of time,
// because its scripts could then change after they were listed.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  addHashes,
  collectHashes,
  hasInlineAttribute,
} from "../lib/security-policy.mts";

const folder = process.argv[2] ?? ".next";
const read = (...path) => readFileSync(join(folder, ...path), "utf8");

const { routes, dynamicRoutes } = JSON.parse(read("prerender-manifest.json"));
const changing = Object.entries(routes)
  .filter(([, r]) => r.initialRevalidateSeconds !== false)
  .map(([route]) => route)
  .concat(Object.keys(dynamicRoutes));
const pages = Object.keys(JSON.parse(read("app-path-routes-manifest.json")))
  .filter((file) => file.endsWith("/page"))
  .map((file) => file.slice(0, -"/page".length) || "/");
const missing = pages.filter((page) => !(page in routes));
if (changing.length || missing.length)
  throw new Error(
    `These pages are not built ahead of time: ${[...changing, ...missing].join(", ")}`,
  );

const found = { scripts: new Set(), styles: new Set() };
const files = readdirSync(join(folder, "server/app"), {
  recursive: true,
}).filter((file) => file.endsWith(".html"));
// Next.js makes this page itself, for a server that has crashed, and it cannot be replaced.
// It stays readable without its inline styles.
const builtIn = "_global-error.html";
for (const file of files) {
  const html = read("server/app", file);
  collectHashes(html, found);
  if (file !== builtIn && hasInlineAttribute(html))
    throw new Error(
      `${file} has a style or event attribute, which the policy refuses. Use a class instead.`,
    );
}

const manifest = "routes-manifest.json";
writeFileSync(join(folder, manifest), addHashes(read(manifest), found));
console.log(
  `Security policy: ${found.scripts.size} inline scripts and ${found.styles.size} inline styles listed, from ${files.length} pages.`,
);
