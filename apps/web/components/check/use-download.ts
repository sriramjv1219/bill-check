"use client";

import { useState } from "react";
import type { PaperInput, PaperKind } from "@bill-check/core";
import { Updated } from "@/lib/check/updated";
import { loadMaker } from "@/lib/papers/load";
import { paperOf } from "@/lib/papers/paper-of";
import { check } from "./use-check";

/** S72.5: the name says which paper it is, and nothing about the bill. */
export const fileNames: Record<PaperKind, string> = {
  summary: "billing-desk-summary.pdf",
  query: "query-letter.pdf",
  item: "itemised-bill-request.pdf",
  report: "bill-check-report.pdf",
};

function save(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const address = URL.createObjectURL(
    new Blob([bytes], { type: "application/pdf" }),
  );
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Some phones read the file only a moment after the tap.
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}

/** Makes a paper as a PDF on the phone and saves it. "failed" until the next try. */
export function useDownload(input: PaperInput) {
  const [failed, setFailed] = useState(false);
  // A second tap on a slow phone would save the same paper twice.
  const [busy, setBusy] = useState(false);
  const download = async (kind: PaperKind, own?: string) => {
    setFailed(false);
    setBusy(true);
    try {
      const maker = await loadMaker();
      const bytes =
        kind === "summary"
          ? maker.summary(input)
          : maker.pdf(paperOf(kind, input, own));
      save(bytes as Uint8Array<ArrayBuffer>, fileNames[kind]);
      await check.noteDownload();
    } catch (error) {
      if (error instanceof Updated) check.appUpdated();
      else setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return { download, failed, busy };
}
