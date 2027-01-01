// F6 S75.2: screens that are no part of the first download of a page, as the page questions are not (F4). Fetched when
// the family has agreed, with the builder of the papers, so that they are here when they are needed.

export type LaterScreens = typeof import("@/components/check/later-screens");

let loaded: LaterScreens | null = null;

/** The screens if they are here already, so that nothing flashes. */
export const laterScreens = () => loaded;

export const loadLaterScreens = async () =>
  (loaded = await import("@/components/check/later-screens"));
