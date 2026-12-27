import type { ReactNode } from "react";

/** A page with one message and one way out. */
export function Notice({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto grid max-w-md justify-items-start gap-4 p-4">
      <h1 className="text-2xl font-bold">{heading}</h1>
      {children}
    </main>
  );
}
