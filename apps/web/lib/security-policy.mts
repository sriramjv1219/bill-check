// The security policy sent with every page and script. See S11 in docs/features/F1-start-a-private-check.md.
// Next.js puts small inline scripts in each page. They are known only after the build, so the page
// policy holds a placeholder that scripts/add-security-policy.mjs replaces with their hashes.
// If that step is ever skipped, inline scripts are refused: the site breaks instead of losing its protection.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { NextAdapter } from "next";

export const SCRIPT_HASHES = "'sha256-SCRIPT-HASHES-ADDED-AFTER-BUILD'";
export const STYLE_HASHES = "'sha256-STYLE-HASHES-ADDED-AFTER-BUILD'";

const pagePolicy = [
  "default-src 'none'",
  `script-src 'self' ${SCRIPT_HASHES}`,
  "worker-src 'self'",
  "connect-src 'self'",
  "img-src 'self' blob:",
  `style-src 'self' ${STYLE_HASHES}`,
  "font-src 'self'",
  "base-uri 'none'",
  // Not 'none': the Reload button on Next.js's own crash page is a form.
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// A worker follows the policy sent with its own script, not the page's.
const scriptPolicy = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "connect-src 'self'",
].join("; ");

// These two keep our pages apart from every other website, and only then a browser allows a reader several threads. A
// file from another website is refused, unless that website allows it. A worker needs them with its own script.
const isolated = [
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
];

const rule = (source: string, policy: string) => ({
  source,
  headers: [
    ...isolated,
    { key: "Content-Security-Policy", value: policy },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "no-referrer" },
  ],
});

export const securityHeaders = [
  rule("/((?!_next/static/|readers/).*)", pagePolicy),
  rule("/_next/static/:path*", scriptPolicy),
  rule("/readers/:path*", scriptPolicy),
];

export type InlineHashes = { scripts: Set<string>; styles: Set<string> };

const hash = (text: string) =>
  `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;

const inlineScript = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const inlineStyle = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;

/** Adds the hash of every inline script and style in one built page. */
export function collectHashes(html: string, found: InlineHashes) {
  for (const [, attributes = "", text = ""] of html.matchAll(inlineScript))
    if (!/\ssrc=/i.test(attributes)) found.scripts.add(hash(text));
  for (const [, text = ""] of html
    .replace(inlineScript, "")
    .matchAll(inlineStyle))
    found.styles.add(hash(text));
}

/**
 * The pages of a built site. Next.js writes them to server/app. When a host such as Vercel builds through
 * its own adapter, it writes them to server/route-cache instead. server/pages only holds copies of two of them.
 */
export function builtPages(folder: string) {
  const server = join(folder, "server");
  return readdirSync(server, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".html") && !file.startsWith("pages"))
    .map((file) => ({
      name: basename(file),
      html: readFileSync(join(server, file), "utf8"),
    }));
}

/** True if a tag has a style or event attribute. The policy refuses these, so a class is needed instead. */
export const hasInlineAttribute = (html: string) =>
  /<[^>]*\s(style|on[a-z]+)=["']/i.test(html.replace(inlineScript, ""));

/** Puts the hashes in place of the placeholders in Next.js's built list of headers. */
export function addHashes(manifest: string, { scripts, styles }: InlineHashes) {
  for (const placeholder of [SCRIPT_HASHES, STYLE_HASHES])
    if (manifest.split(placeholder).length !== 2)
      throw new Error(`expected exactly one ${placeholder} in the built site.`);
  const join = (hashes: Set<string>) => [...hashes].sort().join(" ");
  const filled = manifest
    .replace(SCRIPT_HASHES, () => join(scripts))
    .replace(` ${STYLE_HASHES}`, () => (styles.size ? ` ${join(styles)}` : ""));
  if (!scripts.size) throw new Error("no inline scripts were found.");
  return filled;
}

/**
 * A host that builds through its own adapter takes the headers from what `next build` hands that adapter,
 * before scripts/add-security-policy.mjs has run. This puts the hashes in before the host's adapter sees them.
 */
export function withPageHashes(host: NextAdapter): NextAdapter {
  return {
    ...host,
    async onBuildComplete(context) {
      const found: InlineHashes = { scripts: new Set(), styles: new Set() };
      for (const { html } of builtPages(context.distDir))
        collectHashes(html, found);
      const { routing } = context;
      const headers = addHashes(
        JSON.stringify(routing.beforeMiddleware),
        found,
      );
      await host.onBuildComplete?.({
        ...context,
        routing: { ...routing, beforeMiddleware: JSON.parse(headers) },
      });
    },
  };
}
