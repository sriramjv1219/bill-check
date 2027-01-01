"use client";

import { useEffect, useState, type ComponentType } from "react";
import { wording } from "@bill-check/core";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import {
  laterScreens,
  loadLaterScreens,
  type LaterScreens,
} from "@/lib/check/load-screens";
import { siteAnswers } from "@/lib/check/updated";
import { Problems } from "./problems";
import { check } from "./use-check";

// F6 S75.2: each of these is shown once its code is here, which is nearly always at once.

function later<Props extends object>(
  pick: (screens: LaterScreens) => ComponentType<Props>,
) {
  return function Later(props: Props) {
    const [screens, setScreens] = useState(laterScreens);
    // A file that did not load without a signal is asked for again, when the family asks and when the signal is back.
    const [tries, setTries] = useState(0);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (screens) return;
      let isShown = true;
      const again = () => setTries((count) => count + 1);
      addEventListener("online", again);
      loadLaterScreens().then(
        (found) => isShown && setScreens(found),
        // If our site can be reached, the file is gone: a newer version was published.
        async () => {
          if (await siteAnswers()) check.appUpdated();
          if (isShown) setFailed(true);
        },
      );
      return () => {
        isShown = false;
        removeEventListener("online", again);
      };
    }, [screens, tries]);
    if (!screens)
      return (
        <Screen
          heading={failed ? wording.failed.heading : undefined}
          actions={
            failed && (
              <Button size="touch" onClick={() => setTries(tries + 1)}>
                {wording.reading.signal.again}
              </Button>
            )
          }
        >
          <Problems />
        </Screen>
      );
    const Loaded = pick(screens);
    return <Loaded {...props} />;
  };
}

export const Finished = later((screens) => screens.Finished);
export const FirstLook = later((screens) => screens.FirstLook);
export const PaperScreens = later((screens) => screens.PaperScreens);
