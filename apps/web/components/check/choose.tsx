"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { useCheck } from "./use-check";

/** A button that opens the camera, or the photos and files on the phone. */
export function Choose({
  label,
  accept,
  camera = false,
  several = false,
  main = false,
  className = "",
  onChoose,
}: {
  label: string;
  accept: string;
  /** Opens the camera, for one photo at a time. */
  camera?: boolean;
  several?: boolean;
  main?: boolean;
  className?: string;
  onChoose: (files: File[]) => void;
}) {
  const { adding } = useCheck();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        size="touch"
        variant={main ? "default" : "outline"}
        className={`border-input data-disabled:opacity-50 ${className}`}
        disabled={adding}
        focusableWhenDisabled
        onClick={() => input.current?.click()}
      >
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={several}
        capture={camera ? "environment" : undefined}
        onChange={({ currentTarget }) => {
          const chosen = [...(currentTarget.files ?? [])];
          // Otherwise choosing the same file again would do nothing.
          currentTarget.value = "";
          onChoose(chosen);
        }}
      />
    </>
  );
}
