import { cal01 } from "./cal-01";
import { cal02 } from "./cal-02";
import { cal03 } from "./cal-03";
import { cal04 } from "./cal-04";
import { cal06 } from "./cal-06";
import { cal07 } from "./cal-07";
import { dailyExcess } from "./daily-excess";
import { dup01 } from "./dup-01";
import { los01 } from "./los-01";
import { los03 } from "./los-03";
import { overMrp } from "./mrp";
import { rm02 } from "./rm-02";
import { roomOverlap } from "./room-overlap";
import { rx03 } from "./rx-03";
import type { Check, CheckId } from "./types";
import { unexplained } from "./unexplained";

/** The code of each check. A check without code is listed as not run. */
export const registry: Partial<Record<CheckId, Check>> = {
  "CAL-01": cal01,
  "CAL-02": cal02,
  "CAL-03": cal03,
  "CAL-04": cal04,
  "CAL-06": cal06,
  "CAL-07": cal07,
  "RX-01": overMrp("medicines"),
  "CON-04": overMrp("consumables"),
  "LOS-01": los01,
  "LOS-03": los03,
  "RM-02": rm02,
  "ROOM-OVERLAP": roomOverlap,
  "DAILY-EXCESS": dailyExcess,
  "DUP-01": dup01,
  "RX-03": rx03,
  UNEXPLAINED: unexplained,
};
