import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  addHashes,
  collectHashes,
  hasInlineAttribute,
  securityHeaders,
  type InlineHashes,
} from "./security-policy.mts";

const sha = (text: string) =>
  `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
const empty = (): InlineHashes => ({ scripts: new Set(), styles: new Set() });

describe("S11.2 listing a page's own inline scripts", () => {
  test("lists inline scripts and styles, but not script files", () => {
    const found = empty();
    collectHashes(
      `<style>a{}</style><script>one()</script><script src="/x.js" async=""></script><script id="t">two("<style>no</style>")</script>`,
      found,
    );
    expect([...found.scripts]).toEqual([
      sha("one()"),
      sha('two("<style>no</style>")'),
    ]);
    expect([...found.styles]).toEqual([sha("a{}")]);
  });

  test("finds style and event attributes, but not inside a script", () => {
    expect(hasInlineAttribute('<p style="color:red">')).toBe(true);
    expect(hasInlineAttribute('<p class="a" onclick="x()">')).toBe(true);
    expect(hasInlineAttribute('<script>"<p style=\\"a\\">"</script>')).toBe(
      false,
    );
    expect(hasInlineAttribute('<p class="style">style="x"</p>')).toBe(false);
  });

  test("puts the hashes in the policy, and refuses to guess", () => {
    const built = JSON.stringify(securityHeaders);
    const filled = addHashes(built, {
      scripts: new Set([sha("b"), sha("a")]),
      styles: new Set(),
    });
    expect(filled).toContain(
      `script-src 'self' ${[sha("a"), sha("b")].sort().join(" ")};`,
    );
    expect(filled).toContain("style-src 'self';");
    expect(filled).not.toContain("ADDED-AFTER-BUILD");
    expect(() => addHashes(built, empty())).toThrow("no inline scripts");
    expect(() =>
      addHashes("{}", { scripts: new Set(["x"]), styles: new Set() }),
    ).toThrow("expected exactly one");
  });
});

describe("S11.4 the step after the build", () => {
  let folder: string;
  const write = (file: string, content: unknown) =>
    writeFileSync(
      join(folder, file),
      typeof content === "string" ? content : JSON.stringify(content),
    );
  const run = async () => {
    vi.resetModules();
    process.argv[2] = folder;
    await import("../scripts/add-security-policy.mjs");
  };

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    folder = mkdtempSync(join(tmpdir(), "policy-"));
    mkdirSync(join(folder, "server/app"), { recursive: true });
    write("prerender-manifest.json", {
      routes: { "/": { initialRevalidateSeconds: false } },
      dynamicRoutes: {},
    });
    write("app-path-routes-manifest.json", {
      "/page": "/",
      "/api/route": "/api",
    });
    write("routes-manifest.json", { headers: securityHeaders });
    write("server/app/index.html", "<script>go()</script>");
  });
  afterEach(() => {
    rmSync(folder, { recursive: true });
    vi.restoreAllMocks();
  });

  test("adds the hashes to the built site", async () => {
    await run();
    expect(
      readFileSync(join(folder, "routes-manifest.json"), "utf8"),
    ).toContain(sha("go()"));
  });

  test("stops if a page can change after the build", async () => {
    write("prerender-manifest.json", {
      routes: { "/": { initialRevalidateSeconds: 60 } },
      dynamicRoutes: {},
    });
    await expect(run()).rejects.toThrow("not built ahead of time: /");
  });

  test("stops if a page is made on each visit", async () => {
    write("app-path-routes-manifest.json", {
      "/page": "/",
      "/check/page": "/check",
    });
    await expect(run()).rejects.toThrow("not built ahead of time: /check");
  });

  test("stops at a style attribute, except in Next.js's own crash page", async () => {
    write("server/app/_global-error.html", '<p style="a"><script>x</script>');
    await run();
    write("routes-manifest.json", { headers: securityHeaders });
    write("server/app/index.html", '<p style="a"><script>x</script>');
    await expect(run()).rejects.toThrow("index.html has a style");
  });
});

test("S11.5 usage reporting is off in every command that runs Next.js", () => {
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts: Record<string, string>;
  };
  const commands = Object.values(scripts)
    .flatMap((script) => script.split("&&"))
    .filter((command) => /\bnext /.test(command));
  expect(commands.length).toBeGreaterThanOrEqual(5);
  for (const command of commands)
    expect(command).toContain("NEXT_TELEMETRY_DISABLED=1 next ");
});
