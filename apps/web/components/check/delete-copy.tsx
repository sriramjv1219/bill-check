"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { savingWords } from "@bill-check/core/saving-words";
import { toCode } from "@bill-check/core/record-code";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteCopy, type Deleted } from "@/lib/check/saving";
import { check, useCheck } from "./use-check";

const words = savingWords.delete;
const formId = "delete-copy";

/** F7 S81: "Delete my saved data". It needs the code, and no check. */
export function DeleteCopy() {
  const { screen } = useCheck();
  const router = useRouter();
  const id = useId();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Deleted>();
  // The app keeps a page as it was when a family leaves it. The next visit starts empty, with no code on the screen.
  // It goes up when the family leaves, so that an answer that comes after is not shown on the next visit.
  const visit = useRef(0);
  useLayoutEffect(
    () => () => {
      visit.current++;
      setTyped("");
      setBusy(false);
      setOutcome(undefined);
    },
    [],
  );
  // Whether there is a check to go back to.
  const hasCheck = !["opening", "consent", "declined", "ended"].includes(
    screen,
  );
  // Also back to the check if the Menu there opened this. Asked only after a tap or an answer, so in the browser.
  const toCheck = () => hasCheck || location.hash === "#check";
  const back = () => router.push(toCheck() ? "/check" : "/");

  const remove = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setOutcome(undefined);
    const mine = visit.current;
    const result = await deleteCopy(typed);
    // The copy of the open check is gone, so nothing says any more that it stays.
    if (result === "done") await check.forgetCopy(toCode(typed)!);
    if (mine !== visit.current) return;
    setOutcome(result);
    setBusy(false);
  };

  if (outcome === "done")
    return (
      <Screen
        key="done"
        heading={words.done}
        selectOnLoad
        actions={
          <Button size="touch" onClick={back}>
            {toCheck() ? words.backToCheck : words.backToStart}
          </Button>
        }
      >
        {/* F7 Q8: assumed. The sentence of the mockup. */}
        <p>{words.nothing}</p>
      </Screen>
    );

  return (
    <Screen
      heading={words.open}
      selectOnLoad
      onBack={back}
      actions={
        <>
          <p role="status" className="empty:hidden">
            {busy && words.deleting}
          </p>
          <Button size="touch" type="submit" form={formId} disabled={busy}>
            {words.action}
          </Button>
        </>
      }
    >
      <p>{words.text}</p>
      <form id={formId} onSubmit={remove} className="grid gap-1.5">
        <label htmlFor={id} className="font-semibold">
          {words.label}
        </label>
        <Input
          id={id}
          className="min-h-12 border-input font-mono"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={words.hint}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          {...(outcome && { "aria-describedby": `${id}-message` })}
        />
        {outcome && (
          <p id={`${id}-message`} role="alert" className="font-semibold">
            {words[outcome]}
          </p>
        )}
      </form>
    </Screen>
  );
}
