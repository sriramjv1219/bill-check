// What to do with a check that was not used for a while. Idle time is read from the clock, because a sleeping
// phone stops timers.

const minute = 60_000;
export const warnAfter = 25 * minute;
export const eraseAfter = 30 * minute;

/**
 * "keep" and "warn" leave the check as it is. "idle" and "clock" mean that it has to be erased: nothing
 * happened for 30 minutes, or the clock now shows an earlier time than the last use, so nobody can tell how
 * long it was.
 */
export function judge(lastUsed: number, now: number) {
  const idle = now - lastUsed;
  if (idle < 0) return "clock";
  if (idle >= eraseAfter) return "idle";
  return idle >= warnAfter ? "warn" : "keep";
}
