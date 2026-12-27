import { wording } from "@bill-check/core";

/** Said when an answer could not be saved. */
export function Failed() {
  return (
    <p role="alert" className="font-semibold">
      {wording.failed.heading}
    </p>
  );
}
