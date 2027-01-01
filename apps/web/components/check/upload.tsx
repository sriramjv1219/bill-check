"use client";

import { useEffect } from "react";
import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { billFiles } from "@/lib/check/reading";
import { AddFiles } from "./add-files";
import { FileList } from "./file-list";
import { preloadPageQuestion } from "./page-question-lazy";
import { Problems } from "./problems";
import { check, useCheck } from "./use-check";

const words = wording.upload;

export function Upload() {
  const { files, adding } = useCheck();
  useEffect(preloadPageQuestion, []);
  const pages = billFiles(files);
  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={2}
      onBack={check.back}
      actions={
        pages.length ? (
          <Button
            size="touch"
            className="data-disabled:opacity-50"
            disabled={adding}
            focusableWhenDisabled
            onClick={check.read}
          >
            {words.read}
          </Button>
        ) : (
          !adding && <p>{words.none}</p>
        )
      }
    >
      <Problems />
      <AddFiles />
      <FileList files={pages} onRemove={check.removeFile} />
    </Screen>
  );
}
