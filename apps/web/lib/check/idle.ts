// When a check is too old to keep. Idle time is read from the clock, because a sleeping phone stops timers.

const minute = 60_000;
export const eraseAfter = 30 * minute;

/**
 * True when the check has to be erased: 30 minutes have passed since it was last used, or the clock now
 * shows an earlier time than that, so nobody can tell how long it was.
 */
export const hasExpired = (lastUsed: number, now: number) =>
  now < lastUsed || now - lastUsed >= eraseAfter;
