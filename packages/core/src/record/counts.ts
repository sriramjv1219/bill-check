import type { Why } from "../device-reading/ladder";
import { everyWhy } from "../api";
import { toBill } from "../bill";
import { checkIds } from "../checks/types";
import type { Items } from "../items";
import { markOf } from "../papers/points";
import { judge } from "../photo/judge";
import {
  asCounted,
  sourceOf,
  statusOf,
  type BillRecord,
  type PageRecord,
} from "../reading";

// F7 S84: anonymous counts (design 03). Only names of a fixed list and a number for each. No text of a bill, no amount
// and nothing about the phone.

export { countsAreOn } from "./counts-setting";

import { countStages, type CountStage } from "./counts-setting";

export { countStages, type CountStage };

/** The most that one number can be. */
export const mostCount = 2500;

const routes = [
  "pdf_rules",
  "pdf_ai",
  "device",
  "device_ai_rows",
  "ai_page",
  "not_read",
] as const;
const times = [
  "under_30s",
  "30s_to_1m",
  "1_to_2m",
  "2_to_4m",
  "over_4m",
] as const;
const unfit = [
  "no_wasm",
  "low_memory",
  "data_saver",
  "slow_network",
  "load_failed",
  "interrupted",
  "timed_out",
] as const;
const classes = ["likely_error", "worth_asking"] as const;

const found = (checkId: string, kind: string) =>
  `found_${checkId.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${kind}`;

/** F7 Q17: assumed. The names that the design does not give are these. */
export const countNames: ReadonlySet<string> = new Set([
  "bill_read",
  "report_opened",
  "pages_read",
  "pages_failed",
  "lines_read",
  "lines_corrected",
  "rows_agreed",
  "rows_differed",
  "rows_settled",
  "issues_not_confirmed",
  "every_page_yes",
  "every_page_not_sure",
  "every_page_added",
  "will_ask",
  "two_bills",
  "ai_limit_met",
  "ai_unavailable",
  "family_stopped_waiting",
  ...checkIds.flatMap((id) => classes.map((kind) => found(id, kind))),
  ...routes.map((one) => `route_${one}`),
  ...[...everyWhy, "unknown"].map((one) => `why_${one}`),
  ...times.map((one) => `device_time_${one}`),
  ...unfit.map((one) => `device_${one}`),
]);

export type Counts = Record<string, number>;

function routeOf(page: PageRecord, looked: boolean): (typeof routes)[number] {
  const source = sourceOf(page);
  if (source === "ai") return page.handledAs === "pdf" ? "pdf_ai" : "ai_page";
  if (source === "pdf") return "pdf_rules";
  return looked ? "device_ai_rows" : "device";
}

function timeOf(milliseconds: number): (typeof times)[number] {
  const upTo = [30_000, 60_000, 120_000, 240_000];
  const i = upTo.findIndex((end) => milliseconds < end);
  return times[i < 0 ? upTo.length : i]!;
}

/** What is counted when this stage is reached. Nothing that is 0 is listed. */
export function countsOf(
  stage: CountStage,
  record: BillRecord,
  pages: PageRecord[],
  items: Items,
): Counts {
  const counts: Counts = {};
  const add = (name: string, by = 1) => {
    if (by > 0) counts[name] = Math.min(mostCount, (counts[name] ?? 0) + by);
  };
  const looks = record.looks ?? [];

  // A page that was read in part gave lines, so it counts as read.
  const isRead = (page: PageRecord, i: number) =>
    ["read", "partly"].includes(statusOf(record, page, i + 1) ?? "");

  if (stage === "read") {
    add("bill_read");
    pages.forEach((page, i) =>
      add(isRead(page, i) ? "pages_read" : "pages_failed"),
    );
    if (record.photoPages) add(`device_time_${timeOf(record.deviceMs)}`);
    if (record.deviceUnfit) add(`device_${record.deviceUnfit}`);
    else if (record.timeouts) add("device_timed_out");
    return counts;
  }

  const judged = judge(record, pages, items);

  if (stage === "looked_again") {
    // How a page was read is known only now, when its parts have been looked at.
    pages.forEach((page, i) => {
      const looked =
        !!page.crops?.length ||
        looks.some(({ file, at }) => file === page.file && at === page.at);
      add(`route_${isRead(page, i) ? routeOf(page, looked) : "not_read"}`);
      for (const why of new Set<Why>(page.aiWhy)) add(`why_${why}`);
    });
    for (const crop of pages.flatMap(({ crops }) => crops ?? []))
      if (crop.page) add("rows_settled", crop.ids.length);
    for (const page of judged?.evidence.pages.values() ?? []) {
      add("rows_agreed", page.rows - page.doubtful);
      add("rows_differed", page.doubtful);
    }
    for (const look of looks)
      if (look.state === "read") add("rows_settled", look.ids.length);
    add("issues_not_confirmed", judged?.unconfirmed.length ?? 0);
    const { noHelp } = record;
    if (noHelp) add(noHelp.code === "BUSY" ? "ai_unavailable" : "ai_limit_met");
    if (pages.some(({ leftOut }) => leftOut === "stopped"))
      add("family_stopped_waiting");
    return counts;
  }

  add("report_opened");
  for (const page of toBill(record, asCounted(record, pages), items).pages)
    for (const line of page.lines) {
      add("lines_read");
      if (line.corrected) add("lines_corrected");
    }
  for (const answer of record.answers ?? []) {
    if (answer.ask === "every_page") add(`every_page_${answer.answer}`);
    if (answer.ask === "two_bills") add("two_bills");
  }
  for (const finding of judged?.findings ?? []) {
    add(found(finding.checkId, finding.class));
    if (markOf(record.marks ?? {}, finding) === "ask") add("will_ask");
  }
  return counts;
}
