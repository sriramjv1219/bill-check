"use client";

import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { AddFiles } from "./add-files";
import { Failed } from "./failed";
import { FileList } from "./file-list";
import { check, useCheck } from "./use-check";

const words = wording.upload;

export function Upload() {
  const { files, adding, problem, updated } = useCheck();
  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      step={2}
      onBack={check.back}
      actions={!files.length && !adding && <p>{words.none}</p>}
    >
      {problem && <Failed />}
      <div role="alert" className="empty:hidden">
        {updated && (
          <Button size="touch" className="w-full" onClick={check.reload}>
            {wording.updated}
          </Button>
        )}
      </div>
      <AddFiles />
      <FileList files={files} onRemove={check.removeFile} />
    </Screen>
  );
}
