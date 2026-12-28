"use client";

import { useRef, type ReactNode } from "react";
import { wording } from "@bill-check/core";
import { Button } from "@/components/ui/button";
import { check, useCheck } from "./use-check";

const words = wording.upload;

/** The ways to add pages. While pages are being added, the camera stays closed: see "Save before anything risky". */
export function AddFiles() {
  const { adding, refused, files } = useCheck();
  return (
    <section className="grid gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Choose
          label={words.takePhotos}
          accept="image/*"
          camera
          main={!files.length}
        />
        <Choose label={words.choosePhotos} accept="image/*" />
        <Choose label={words.choosePdf} accept="application/pdf,.pdf" />
      </div>
      <p role="status" className="font-semibold empty:sr-only">
        {adding && words.adding}
      </p>
      {refused.length > 0 && (
        <div role="alert" className="grid gap-2">
          {refused.map(({ reason, names }) => (
            <div key={reason}>
              {/* This sentence is about all the extra files, not about one. */}
              {reason !== "files" && (
                <p className="wrap-anywhere">{names.join(", ")}</p>
              )}
              <p className="font-semibold">{words.refused[reason]}</p>
            </div>
          ))}
        </div>
      )}
      <p className="text-muted-foreground">{words.limits}</p>
      <div>
        <Advice title={words.tips.title}>
          <ul className="grid list-disc gap-1.5 pl-5">
            {words.tips.list.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </Advice>
        <Advice title={words.whatsApp.title}>
          <p>{words.whatsApp.text}</p>
        </Advice>
      </div>
    </section>
  );
}

function Choose({
  label,
  accept,
  camera = false,
  main = false,
}: {
  label: string;
  accept: string;
  /** Opens the camera, for one photo at a time. */
  camera?: boolean;
  main?: boolean;
}) {
  const { adding } = useCheck();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        size="touch"
        variant={main ? "default" : "outline"}
        className={`border-input data-disabled:opacity-50 ${camera ? "col-span-2" : ""}`}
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
        multiple={!camera}
        capture={camera ? "environment" : undefined}
        onChange={({ currentTarget }) => {
          const chosen = [...(currentTarget.files ?? [])];
          // Otherwise choosing the same file again would do nothing.
          currentTarget.value = "";
          void check.addFiles(chosen);
        }}
      />
    </>
  );
}

function Advice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="border-b">
      <summary className="cursor-pointer rounded-sm py-3 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-solid">
        {title}
      </summary>
      <div className="pb-3">{children}</div>
    </details>
  );
}
