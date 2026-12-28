"use client";

import { wording } from "@bill-check/core";
import { useCheck } from "./use-check";

const words = wording.upload;

/** What happens with the files the family chose: they are being added, or some were refused, and why. */
export function Refusals() {
  const { adding, refused } = useCheck();
  return (
    <>
      <p role="status" className="font-semibold empty:sr-only">
        {adding && words.adding}
      </p>
      {refused.length > 0 && (
        <div role="alert" className="grid gap-2">
          {refused.map(({ reason, names }) => (
            <div key={reason}>
              {/* This sentence is about all the extra files, not about one. */}
              {reason !== "files" && (
                <p className="wrap-anywhere">{names.join(", ")}</p>
              )}
              <p className="font-semibold">{words.refused[reason]}</p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
