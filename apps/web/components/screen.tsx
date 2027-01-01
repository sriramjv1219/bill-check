import type { ReactNode } from "react";
import { wording } from "@bill-check/core";
import { Heading } from "./heading";
import { Menu } from "./menu";
import { Progress } from "./progress";
import { Button } from "./ui/button";

/** The frame of every screen: the app's name, one heading, and actions that stay in view at the bottom. */
export function Screen({
  heading,
  selectOnLoad,
  step,
  onBack,
  actions,
  children,
}: {
  /** Left out only while the right screen is not known yet. */
  heading?: string;
  selectOnLoad?: boolean;
  step?: 1 | 2 | 3 | 4 | 5;
  onBack?: () => void;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between border-b py-0.5 pr-1 pl-4">
        <p className="text-lg font-bold">{wording.appName}</p>
        <Menu />
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 pt-5 pb-8">
        {step && <Progress step={step} />}
        {onBack && (
          <Button
            size="touch"
            variant="ghost"
            className="-my-2 -ml-4 self-start justify-self-start"
            onClick={onBack}
          >
            <span aria-hidden>←&nbsp;</span>
            {wording.back}
          </Button>
        )}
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
