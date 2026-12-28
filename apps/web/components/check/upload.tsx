"use client";

import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Failed } from "./failed";
import { FileList } from "./file-list";
import { check, useCheck } from "./use-check";

const words = wording.upload;

export function Upload() {
  const { files, problem } = useCheck();
  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={2}
      onBack={check.back}
      actions={!files.length && <p>{words.none}</p>}
    >
      {problem && <Failed />}
      <FileList files={files} onRemove={check.removeFile} />
    </Screen>
  );
}
