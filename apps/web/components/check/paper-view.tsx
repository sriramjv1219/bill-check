"use client";

import { paperWords } from "@bill-check/core/papers";
import { type PaperInput } from "@bill-check/core";

import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { paperOf } from "@/lib/papers/paper-of";
import { PaperBody } from "./paper-body";
import { UndrawnNote } from "./undrawn-note";
import { Problems } from "./problems";
import { useDownload } from "./use-download";
import { check } from "./use-check";

/** F6 S67, S68: the summary or the report, as its PDF will be. */
export function PaperView({
  kind,
  input,
}: {
  kind: "summary" | "report";
  input: PaperInput;
}) {
  const { download, failed, busy } = useDownload(input);
  const back = () => void check.openPaper("papers");
  return (
    <Screen
      heading={paperWords.names[kind]}
      selectOnLoad
      step={4}
      onBack={back}
      actions={
        <Button
          size="touch"
          disabled={busy}
          onClick={() => void download(kind)}
        >
          {paperWords.papers.download}
        </Button>
      }
    >
      <Problems />
      {failed && <p role="alert">{paperWords.pdf.failed}</p>}
      <UndrawnNote text={JSON.stringify(paperOf(kind, input))} />
      <PaperBody paper={paperOf(kind, input)} />
      {kind === "summary" && (
        <p className="text-muted-foreground">{paperWords.summary.byHand}</p>
      )}
    </Screen>
  );
}
