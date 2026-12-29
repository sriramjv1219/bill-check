import type { Check, CheckId } from "./types";

/** The code of each check. A check without code is listed as not run. */
export const registry: Partial<Record<CheckId, Check>> = {};
