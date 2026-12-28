// next.config.ts uses this adapter only where a host has set its own in NEXT_ADAPTER_PATH, as Vercel does.
// It hands everything to the host's adapter, with the hashes of the inline scripts in the headers.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { withPageHashes } from "../lib/security-policy.mts";

const path = createRequire(import.meta.url).resolve(
  process.env.NEXT_ADAPTER_PATH,
);
const host = await import(pathToFileURL(path).href);

export default withPageHashes(host.default ?? host);
