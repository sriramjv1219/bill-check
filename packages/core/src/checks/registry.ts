import { cal01 } from "./cal-01";
import { cal02 } from "./cal-02";
import { cal03 } from "./cal-03";
import { cal04 } from "./cal-04";
import { cal06 } from "./cal-06";
import { cal07 } from "./cal-07";
import { overMrp } from "./mrp";
import type { Check, CheckId } from "./types";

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
};
