// F6 S72.1: the PDF builder and its font. They are no part of any page: they are fetched when the family has agreed,
// so that a new release during the visit cannot take them away.

import { siteAnswers, Updated } from "@/lib/check/updated";
import type { Maker } from "./make";

/** Long enough for a slow phone, and short enough that nobody waits for a hanging connection. */
const limit = 30_000;

const font = async (name: string) => {
  const signal = AbortSignal.timeout(limit);
  const answer = await fetch(`/papers/${name}.ttf`, { signal });
  if (!answer.ok) throw new Error(`the font ${name} did not load.`);
  return new Uint8Array(await answer.arrayBuffer());
};

async function load(): Promise<Maker> {
  try {
    const [{ createMaker }, regular, bold] = await Promise.all([
      import("./make"),
      font("regular"),
      font("bold"),
    ]);
    return createMaker({ regular, bold });
  } catch (error) {
    // If our site can be reached, the file is gone: a newer version was published.
    throw (await siteAnswers()) ? new Updated() : error;
  }
}

let loading: Promise<Maker> | undefined;

export function loadMaker(): Promise<Maker> {
  loading ??= load().catch((error) => {
    loading = undefined;
    throw error;
  });
  return loading;
}
