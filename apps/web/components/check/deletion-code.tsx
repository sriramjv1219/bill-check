import { inGroups } from "@bill-check/core/record-code";

/** The code in groups of four, which can be read out and written down. */
export function DeletionCode({ code }: { code: string }) {
  return (
    <p
      translate="no"
      className="rounded-lg border border-input bg-muted p-3 text-center font-mono text-lg font-semibold select-all"
    >
      {inGroups(code)}
    </p>
  );
}
