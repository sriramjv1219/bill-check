"use client";

import { Screen } from "@/components/screen";
import { hardPages } from "@/lib/check/reading";
import { Consent } from "./consent";
import { Declined } from "./declined";
import { Ended } from "./ended";
import { FirstLook } from "./first-look";
import { Moment } from "./moment";
import { NothingRead } from "./nothing-read";
import { PaperScreens } from "./paper-screens";
import { PageQuestion } from "./page-question-lazy";
import { Password } from "./password";
import { Reading } from "./reading";
import { Unreadable } from "./unreadable";
import { Upload } from "./upload";
import { useCheck } from "./use-check";

/** Shows the screen the check is on. */
export function CheckScreens() {
  const { screen, asking, reading, items } = useCheck();
  // Also after "← Back" while files were being added: adding waits for the answer.
  if (asking) return <Password asking={asking} />;
  switch (screen) {
    case "opening":
      return <Screen />;
    case "consent":
      return <Consent />;
    case "declined":
      return <Declined />;
    case "moment":
      return <Moment />;
    case "upload":
      return <Upload />;
    case "reading":
      return <Reading reading={reading!} />;
    case "page_question":
      return <PageQuestion reading={reading!} items={items} />;
    case "unreadable": {
      // None is left once the family has answered. Then the bill is read on.
      const [page] = hardPages(reading!);
      if (page) return <Unreadable page={page} reading={reading!} />;
      return <Reading reading={reading!} />;
    }
    case "nothing_read":
      return <NothingRead />;
    case "first_look":
      return <FirstLook reading={reading!} items={items} />;
    case "choose":
    case "papers":
    case "summary":
    case "report":
    case "query":
    case "item":
    case "leaving":
      return <PaperScreens screen={screen} reading={reading!} items={items} />;
    case "ended":
      return <Ended />;
  }
}
