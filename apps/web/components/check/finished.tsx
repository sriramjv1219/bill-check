import { savingShortWords } from "@bill-check/core";
import { paperWords } from "@bill-check/core/papers";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import type { CopyLeft } from "@/lib/check/tab";

const words = paperWords.finished;

/** F6 S74.2: after "Finish and erase the bill". */
export function Finished({
  afterDeath,
  copy,
}: {
  afterDeath: boolean;
  /** F7 S83.2: what became of the copy, if one was sent. */
  copy?: CopyLeft;
}) {
  return (
    <Screen
      heading={words.heading}
      selectOnLoad
      actions={
        // A full page load, so nothing of the old check is left in memory.
        <Button size="touch" onClick={() => location.replace("/")}>
          {words.again}
        </Button>
      }
    >
      <p>{words.papers}</p>
      <p>{copy ? savingShortWords.finished[copy] : words.noCopy}</p>
      <p>{afterDeath ? words.strength : words.hope}</p>
    </Screen>
  );
}
