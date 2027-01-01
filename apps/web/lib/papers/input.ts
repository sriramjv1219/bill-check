import {
  afterLooks,
  canCheck,
  isCounted,
  judge,
  sourceOf,
  statusOf,
  toBill,
  type BillRecord,
  type Items,
  type Moment,
  type PageRecord,
  type PaperInput,
  type ReadBy,
  type UnreadPage,
} from "@bill-check/core";

const unreadWhy: UnreadPage["why"][] = [
  "failed",
  "partly",
  "not_sent",
  "stopped",
  "skipped",
];

function readByOf({ looksUsed }: BillRecord, pages: PageRecord[]): ReadBy {
  const sources = pages.map(sourceOf);
  if (sources.length && sources.every((source) => source === "ai")) return "ai";
  if (sources.includes("ai")) return "pages";
  return looksUsed > 0 ? "rows" : "phone";
}

const sure = (read: { value: string; clear: boolean } | null | undefined) =>
  read?.clear ? read.value : null;

/**
 * What the papers are made from: the bill as the screens show it, with the family's corrections. Only points that hold
 * are taken. Those that could still change stay out of every paper (F6 S73.2).
 */
export function toPaperInput(
  record: BillRecord,
  pages: PageRecord[],
  items: Items,
  moment: Moment,
): PaperInput {
  const bill = toBill(record, pages, items);
  const judged = canCheck(
    pages.filter((page, i) => isCounted(record, page, i + 1)),
  )
    ? judge(record, pages, items)
    : null;
  const unread = pages.flatMap((page, i): UnreadPage[] => {
    const why = statusOf(record, page, i + 1) as UnreadPage["why"];
    return unreadWhy.includes(why) ? [{ page: i + 1, why }] : [];
  });
  const after = judged?.seen ? afterLooks(record, pages, judged) : null;
  return {
    // F6 Q11: assumed. A paper leaves a line blank rather than state what we are not sure that we read.
    hospital: sure(bill.hospital),
    admitted: sure(bill.admitted),
    discharged: sure(bill.discharged),
    nights: sure(bill.admitted) && sure(bill.discharged) ? bill.nights : null,
    moment,
    result: judged && {
      bill,
      checkBill: judged.checkBill,
      findings: judged.findings,
      notRun: judged.notRun,
      unconfirmed: judged.unconfirmed,
    },
    marks: record.marks ?? {},
    unread,
    kept: pages.flatMap(({ keptAnyway }, i) => (keptAnyway ? [i + 1] : [])),
    readBy: readByOf(record, pages),
    itemsVersion: items.version,
    looks: after?.failed ? "failed" : after?.open ? "open" : null,
  };
}
