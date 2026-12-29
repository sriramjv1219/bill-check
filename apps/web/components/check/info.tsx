import type { ReactNode } from "react";

/** A calm box beside what the screen is about. */
export function Info({
  heading,
  alert = false,
  children,
}: {
  heading?: string;
  /** Read out as soon as it appears. */
  alert?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      role={alert ? "alert" : undefined}
      className="grid gap-2 rounded-lg border bg-muted p-4"
    >
      {heading && <h2 className="text-lg font-bold">{heading}</h2>}
      {children}
    </section>
  );
}
