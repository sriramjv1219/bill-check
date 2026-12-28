"use client";

import type { ReactNode } from "react";
import { wording } from "@bill-check/core";
import { Choose } from "./choose";
import { Refusals } from "./refusals";
import { check, useCheck } from "./use-check";

const words = wording.upload;

/** The ways to add pages. While pages are being added, the camera stays closed: see "Save before anything risky". */
export function AddFiles() {
  const { files } = useCheck();
  return (
    <section className="grid gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Choose
          label={words.takePhotos}
          accept="image/*"
          camera
          main={!files.length}
          className="col-span-2"
          onChoose={check.addFiles}
        />
        <Choose
          label={words.choosePhotos}
          accept="image/*"
          several
          onChoose={check.addFiles}
        />
        <Choose
          label={words.choosePdf}
          accept="application/pdf,.pdf"
          several
          onChoose={check.addFiles}
        />
      </div>
      <Refusals />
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
