import { wording } from "@bill-check/core";
import { cn } from "@/lib/utils";

const { steps, before, upload } = wording.progress;

/** How far the family has come, in words. The bars only repeat it. */
export function Progress({ step }: { step: 1 | 2 }) {
  return (
    <div className="grid gap-2">
      <div aria-hidden className="flex gap-1">
        {Array.from({ length: steps }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-1.5 flex-1 rounded-full border",
              i < step
                ? "border-primary bg-primary forced-colors:bg-[CanvasText]"
                : "border-input",
            )}
          />
        ))}
      </div>
      <p>{step === 1 ? before : upload}</p>
    </div>
  );
}
