"use client";

import { FileTextIcon } from "lucide-react";
import { useCallback, useRef } from "react";
import { say, wording } from "@bill-check/core";
import { Button } from "@/components/ui/button";
import type { BillFile } from "@/lib/check/vault";

/** What the family has added so far, in order. Each photo is a page, and a PDF can be several. */
export function FileList({
  files,
  onRemove,
}: {
  files: BillFile[];
  onRemove: (place: number) => Promise<void>;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  if (!files.length) return null;
  const starts = files.map((_, i) =>
    files.slice(0, i).reduce((sum, { pages }) => sum + pages, 1),
  );
  const all = files.reduce((sum, { pages }) => sum + pages, 0);
  const onlyPdf = files.length === 1 && files[0]!.small === null;

  return (
    <section className="grid gap-2">
      <h2
        ref={heading}
        tabIndex={-1}
        aria-live="polite"
        className="text-xl font-bold outline-none"
      >
        {onlyPdf ? say.pdfAdded(all) : say.pagesAdded(all)}
      </h2>
      <ul className="grid gap-2">
        {files.map(({ place, name, pages, small }, i) => {
          const label = small ? say.page(starts[i]!) : name;
          return (
            <li
              key={place}
              className="flex items-center gap-3 rounded-lg border p-2"
            >
              {small ? <Small bytes={small} /> : <PdfIcon />}
              <div className="min-w-0 flex-1">
                <p className="wrap-anywhere">{label}</p>
                {!small && (
                  <p className="text-muted-foreground">{say.pages(pages)}</p>
                )}
              </div>
              <Button
                size="touch"
                variant="ghost"
                onClick={async () => {
                  // The button goes with its file, so the place to go on from is the new number of pages. After the
                  // last file that is gone too, and the screen's heading is next.
                  const next =
                    files.length > 1
                      ? heading.current
                      : document.querySelector("h1");
                  next?.focus();
                  await onRemove(place);
                }}
              >
                {wording.upload.remove}
                <span className="sr-only"> {label}</span>
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const frame = "h-16 w-12 shrink-0 rounded-sm border bg-muted";

export function PdfIcon() {
  return (
    <span className={`${frame} grid place-items-center`} aria-hidden>
      <FileTextIcon className="size-6" />
    </span>
  );
}

/** A small picture from the locked storage. It has an address only while it is on the screen. */
export function Small({ bytes }: { bytes: NonNullable<BillFile["small"]> }) {
  const show = useCallback(
    (image: HTMLImageElement) => {
      const address = URL.createObjectURL(
        new Blob([bytes], { type: "image/jpeg" }),
      );
      image.src = address;
      return () => URL.revokeObjectURL(address);
    },
    [bytes],
  );
  return (
    // The picture is on the phone, so there is nothing for Next.js to make smaller.
    // eslint-disable-next-line @next/next/no-img-element
    <img alt="" className={`${frame} object-contain`} ref={show} />
  );
}
