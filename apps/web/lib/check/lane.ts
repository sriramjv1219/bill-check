// Storage work, one step at a time and in order, so erasing always comes after an earlier save.

/** The storage did not answer in time. The step was cancelled. */
export class Late extends Error {}

/** The family left, so the step was cancelled. */
export class Cancelled extends Error {}

type Options = {
  /**
   * Called if the step still worked after it was given up. The browser cannot cancel a save that is already
   * being written, and the family has been told that it failed.
   */
  undo?: () => void;
  /** Erasing is never cancelled: it is better late than not at all. */
  keepGoing?: boolean;
};

export function createLane(wait: (milliseconds: number) => Promise<unknown>) {
  // When the last step really ended, and when it ended or was given up. A step runs only after the first.
  // Its time counts from the second, so a step that waits its turn does not lose time, and one behind a
  // stuck step does not wait for ever.
  let ended: Promise<unknown> = Promise.resolve();
  let givenUp: Promise<unknown> = Promise.resolve();
  const open = new Set<AbortController>();

  return {
    /** Runs a step. It has to stop when the signal says so. Even if it does not, the caller hears in time. */
    run<T>(
      step: (signal: AbortSignal) => Promise<T>,
      limit: number,
      { undo, keepGoing = false }: Options = {},
    ): Promise<T> {
      const controller = new AbortController();
      const { signal } = controller;
      if (!keepGoing) open.add(controller);
      let over = false;

      const running = ended.then(() => {
        signal.throwIfAborted();
        return step(signal);
      });
      ended = running.then(
        () => {
          if (over) undo?.();
        },
        () => {},
      );

      const cancelled = new Promise<never>((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      });
      const late = givenUp
        .then(() => wait(limit))
        .then((): never => {
          if (!keepGoing) controller.abort(new Late());
          throw new Late();
        });
      const outcome = Promise.race([running, cancelled, late]).finally(() => {
        over = true;
        open.delete(controller);
      });
      givenUp = outcome.catch(() => {});
      return outcome;
    },

    /** Cancels every step that is running or waiting, apart from erasing. */
    cancel() {
      for (const controller of [...open]) controller.abort(new Cancelled());
    },
  };
}

export type Lane = ReturnType<typeof createLane>;
