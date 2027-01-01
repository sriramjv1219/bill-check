// F6 S72.1: the PDF builder and its font. They are no part of any page: they are fetched when the family has agreed,
// so that a new release during the visit cannot take them away.

import { siteAnswers, Updated } from "@/lib/check/updated";
import { siteCookies } from "@/lib/readers/site-cookies";
import type { Maker } from "./make";

/** Long enough for a slow phone, and short enough that nobody waits for a hanging connection. */
const limit = 30_000;

const font = async (name: string) => {
  const answer = await fetch(`/papers/${name}.ttf`, {
    signal: AbortSignal.timeout(limit),
    credentials: siteCookies,
  });
  // Only a file that is not there any more means that the app was updated. Anything else can be tried again.
  if (answer.status === 404) throw new Updated();
  if (!answer.ok) throw new Error(`the font ${name} did not load.`);
  return new Uint8Array(await answer.arrayBuffer());
};

/** A script of the builder that does not load is gone, if our site can be reached. */
const builder = () =>
  import("./make").catch(async (error) => {
    throw (await siteAnswers()) ? new Updated() : error;
  });

async function load(): Promise<Maker> {
  const [{ createMaker }, regular, bold] = await Promise.all([
    builder(),
    font("regular"),
    font("bold"),
  ]);
  return createMaker({ regular, bold });
}

let loading: Promise<Maker> | undefined;

export function loadMaker(): Promise<Maker> {
  loading ??= load().catch((error) => {
    loading = undefined;
    throw error;
  });
  return loading;
}
