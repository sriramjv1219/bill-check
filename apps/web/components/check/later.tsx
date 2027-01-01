"use client";

import { useEffect, useState, type ComponentType } from "react";
import { Screen } from "@/components/screen";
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
    useEffect(() => {
      if (screens) return;
      let isShown = true;
      loadLaterScreens().then(
        (found) => isShown && setScreens(found),
        // If our site can be reached, the file is gone: a newer version was published.
        async () => {
          if (await siteAnswers()) check.appUpdated();
        },
      );
      return () => {
        isShown = false;
      };
    }, [screens]);
    if (!screens)
      return (
        <Screen>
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
