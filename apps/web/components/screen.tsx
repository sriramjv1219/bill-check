import type { ReactNode } from "react";
import { wording } from "@bill-check/core";
import { Heading } from "./heading";

/** The frame of every screen: the app's name, one heading, and actions that stay in view at the bottom. */
export function Screen({
  heading,
  selectOnLoad,
  actions,
  children,
}: {
  /** Left out only while the right screen is not known yet. */
  heading?: string;
  selectOnLoad?: boolean;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b px-4 py-3">
        <p className="text-lg font-bold">{wording.appName}</p>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 pt-5 pb-8">
        {heading && <Heading text={heading} selectOnLoad={selectOnLoad} />}
        {children}
      </main>
      {actions && (
        <footer className="sticky bottom-0 border-t bg-background py-3">
          <div className="mx-auto grid max-w-2xl gap-2 px-4">{actions}</div>
        </footer>
      )}
    </div>
  );
}
