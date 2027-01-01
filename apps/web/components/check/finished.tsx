import { paperWords } from "@bill-check/core/papers";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";

const words = paperWords.finished;

/** F6 S74.2: after "Finish and erase the bill". */
export function Finished({ afterDeath }: { afterDeath: boolean }) {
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
      <p>{words.noCopy}</p>
      <p>{afterDeath ? words.strength : words.hope}</p>
    </Screen>
  );
}
