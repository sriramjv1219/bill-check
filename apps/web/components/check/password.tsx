"use client";

import { useEffect, useId, useRef } from "react";
import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { State } from "@/lib/check/check";
import { check } from "./use-check";

const words = wording.password;

/** Asks for the password of a protected PDF. It goes straight to the job that opens the file. */
export function Password({ asking }: { asking: NonNullable<State["asking"]> }) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const { name, wrong, trying } = asking;

  // After a wrong password, the field is empty and ready for the next try.
  useEffect(() => {
    if (!wrong || !field.current) return;
    field.current.value = "";
    field.current.focus();
  }, [asking, wrong]);

  const open = () => check.givePassword(field.current?.value ?? "");
  const another = () => check.givePassword(null);

  return (
    <Screen
      // Another PDF is another question: its heading is read out again.
      key={name}
      heading={words.heading}
      selectOnLoad
      step={2}
      onBack={another}
      actions={
        <>
          <Button
            size="touch"
            className="data-disabled:opacity-50"
            disabled={trying}
            focusableWhenDisabled
            onClick={open}
          >
            {words.open}
          </Button>
          <Button
            size="touch"
            variant="outline"
            className="data-disabled:opacity-50"
            disabled={trying}
            focusableWhenDisabled
            onClick={another}
          >
            {words.other}
          </Button>
        </>
      }
    >
      <p className="wrap-anywhere">{name}</p>
      <p>{words.text}</p>
      <div className="grid gap-2">
        <label htmlFor={id} className="font-medium">
          {words.label}
        </label>
        {/* Not in a form, so that no browser sends it or offers to save it as the password of this website. */}
        <Input
          id={id}
          ref={field}
          type="password"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="h-12 border-input text-base md:text-base"
          readOnly={trying}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? `${id}-wrong` : undefined}
          onKeyDown={({ key }) => key === "Enter" && open()}
        />
        {wrong && (
          <p id={`${id}-wrong`} role="alert" className="font-semibold">
            {words.wrong}
          </p>
        )}
        <p role="status" className="font-semibold empty:sr-only">
          {trying && wording.upload.adding}
        </p>
      </div>
    </Screen>
  );
}
