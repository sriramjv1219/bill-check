// Time limits that count only while the phone is awake. A phone that sleeps, or a page in the background, stops its
// timers, and that time is nobody's fault.

type Clock = {
  now: () => number;
  wait: (milliseconds: number) => Promise<unknown>;
};

/** The job took too long. */
export class TooLate extends Error {}

const tick = 1000;
/** A longer gap between two ticks means that the phone slept. */
const slept = 5000;

/** Measures time while the phone is awake, until it is stopped. */
export function stopwatch({ now, wait }: Clock) {
  let spent = 0;
  let last = now();
  let stopped = false;
  let limit: { at: number; reached: () => void } | null = null;

  const look = () => {
    const gap = now() - last;
    last += gap;
    if (gap >= 0 && gap <= slept) spent += gap;
    if (limit && spent >= limit.at) limit.reached();
  };
  const run = async () => {
    while (!stopped) {
      await wait(limit ? Math.min(tick, Math.max(1, limit.at - spent)) : tick);
      if (!stopped) look();
    }
  };

  return {
    /** Runs a job for as long as this time has not been used up. The job itself has to be ended by the caller. */
    async within<T>(milliseconds: number, job: Promise<T>): Promise<T> {
      const late = new Promise<never>((_, reject) => {
        limit = { at: milliseconds, reached: () => reject(new TooLate()) };
      });
      void run();
      try {
        return await Promise.race([job, late]);
      } finally {
        look();
        stopped = true;
      }
    },
    spent: () => spent,
  };
}

/** Runs one job with a limit. */
export const within = <T>(
  clock: Clock,
  milliseconds: number,
  job: Promise<T>,
) => stopwatch(clock).within(milliseconds, job);
