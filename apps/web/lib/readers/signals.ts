/**
 * A signal that ends when any of these does. The same as AbortSignal.any, which Safari before 17.4 and Chrome before 116
 * do not have.
 */
export function anyOf(...signals: AbortSignal[]): AbortSignal {
  const own = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      own.abort(signal.reason);
      break;
    }
    signal.addEventListener("abort", () => own.abort(signal.reason), {
      once: true,
      signal: own.signal,
    });
  }
  return own.signal;
}
