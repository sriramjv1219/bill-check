// Work that goes on while the family waits: a download, reading on the phone, or a request for AI help.

/** The family left the check, so this result does not count any more. */
export class Stopped extends Error {}

/** onProgress is called when a job starts, gets further, or ends by itself. */
export function createWork(onProgress: () => void) {
  const running = new Set<AbortController>();

  return {
    /**
     * Runs a job that can be stopped. The job must end its worker or request when the signal says so. Even if
     * it does not, its result is thrown away: the caller gets Stopped at once.
     *
     * The job calls progress each time something arrives or gets done. That time does not count as idle.
     * While a job waits for a signal or for the family, it must not call it.
     */
    async run<T>(
      job: (signal: AbortSignal, progress: () => void) => Promise<T>,
      /** The app began it by itself, so only what it really gets done counts. Its start and end do not. */
      { byItself = false } = {},
    ): Promise<T> {
      const controller = new AbortController();
      const { signal } = controller;
      const stopped = new Promise<never>((_, reject) => {
        signal.addEventListener("abort", () => reject(new Stopped()));
      });
      const progress = () => {
        if (running.has(controller)) onProgress();
      };
      running.add(controller);
      if (!byItself) progress();
      try {
        return await Promise.race([job(signal, progress), stopped]);
      } finally {
        if (!byItself) progress();
        running.delete(controller);
      }
    },

    /** Stops everything at once. */
    stop() {
      const all = [...running];
      running.clear();
      for (const controller of all) controller.abort();
    },
  };
}

export type Work = ReturnType<typeof createWork>;
