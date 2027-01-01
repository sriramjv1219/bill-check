import most from "./limits.json" with { type: "json" };

// F7 Q10: assumed. How many tries there can be in a minute, counted in this copy of the server. It holds times only:
// nothing says who asked, or what was sent.

const minute = 60_000;

export function createLimit(most: number) {
  let times: number[] = [];
  /** False if there were too many tries in the last minute. */
  return (now: number) => {
    times = times.filter((time) => now - time < minute && time <= now);
    if (times.length >= most) return false;
    times.push(now);
    return true;
  };
}

export type Limits = {
  save: ReturnType<typeof createLimit>;
  remove: ReturnType<typeof createLimit>;
};

export const createLimits = (allowed = most): Limits => ({
  save: createLimit(allowed.save),
  remove: createLimit(allowed.remove),
});
