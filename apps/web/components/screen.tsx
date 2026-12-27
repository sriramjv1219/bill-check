import type { ReactNode } from "react";
import { wording } from "@bill-check/core";

/** The frame of every screen: the app's name, one heading, and actions that stay in view at the bottom. */
export function Screen({
  heading,
  actions,
  children,
}: {
  heading: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b px-4 py-3">
        <p className="text-lg font-bold">{wording.appName}</p>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 pt-5 pb-8">
        <h1 className="text-2xl font-bold text-balance">{heading}</h1>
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
