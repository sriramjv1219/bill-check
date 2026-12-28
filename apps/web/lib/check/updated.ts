/** A part of the app is not on our site any more, because a newer version was published since this page opened. */
export class Updated extends Error {}

/** A connection can hang without failing. Nobody waits longer than this only to learn why something is missing. */
const limit = 5000;

/** What our site says about one of its files now, or null if there is no answer. */
export async function askSite(address: string): Promise<Response | null> {
  const late = new AbortController();
  const timer = setTimeout(() => late.abort(), limit);
  try {
    const { signal } = late;
    return await fetch(address, { cache: "no-store", signal });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Whether our site can be reached. If it can, a file that does not load is gone. */
export const siteAnswers = async () => !!(await askSite("/icon.svg"))?.ok;

/**
 * Whether this page itself is of an earlier version: one of its scripts is gone from our site. A worker that does not
 * start proves nothing alone, because a browser that cannot run it gives the same error, and a reload would not help.
 */
export async function isReplaced(): Promise<boolean> {
  const scripts = document.querySelectorAll<HTMLScriptElement>(
    'script[src*="/_next/"]',
  );
  const all = await Promise.all([...scripts].map(({ src }) => askSite(src)));
  return all.some((answer) => answer?.status === 404);
}
