// Work that goes on while the family waits: a download, reading on the phone, or a request for AI help.

/** The family left the check, so this result does not count any more. */
export class Stopped extends Error {}

export function createWork() {
  const running = new Set<AbortController>();

  return {
    /**
     * Runs a job that can be stopped. The job must end its worker or request when the signal says so. Even if
     * it does not, its result is thrown away: the caller gets Stopped at once.
     */
    async run<T>(job: (signal: AbortSignal) => Promise<T>): Promise<T> {
      const controller = new AbortController();
      const { signal } = controller;
      const stopped = new Promise<never>((_, reject) => {
        signal.addEventListener("abort", () => reject(new Stopped()));
      });
      running.add(controller);
      try {
        return await Promise.race([job(signal), stopped]);
      } finally {
        running.delete(controller);
      }
    },

    /** Stops everything at once. */
    stop() {
      for (const controller of running) controller.abort();
      running.clear();
    },

    isRunning: () => running.size > 0,
  };
}
