import type { Bill } from "../bill";
import type { CheckBill, Finding, NotRun } from "../checks/types";
import type { Unconfirmed } from "../photo/judge";
import type { Mark } from "../reading";
import type { IsoDate } from "../schema";
import type { Moment } from "../wording/moments";

/** One part of a paper. The screen and the PDF show the same list. */
export type Block =
  | { is: "title"; text: string }
  | { is: "heading"; text: string }
  | { is: "text"; text: string; strong?: boolean; soft?: boolean }
  | { is: "row"; label: string; value: string; strong?: boolean; note?: string }
  | { is: "blank"; label: string }
  | { is: "numbered"; items: { text: string; after?: string }[] }
  | { is: "list"; items: string[] }
  | { is: "rule" };

export type PaperKind = "summary" | "query" | "item" | "report";

export type Paper = { kind: PaperKind; blocks: Block[] };

/** A page that was not read, and why. */
export type UnreadPage = {
  page: number;
  why: "failed" | "partly" | "not_sent" | "stopped" | "skipped";
};

export type ReadBy = "phone" | "rows" | "pages" | "ai";

/** What every paper is made from. Only points that hold are in it: never one that is still being checked. */
export type PaperInput = {
  /** What was read, or as the family corrected it. Null where it is not known. */
  hospital: string | null;
  admitted: IsoDate | null;
  discharged: IsoDate | null;
  nights: number | null;
  moment: Moment;
  /** Null if nothing on the bill could be checked. */
  result: {
    bill: Bill;
    checkBill: CheckBill;
    findings: Finding[];
    notRun: NotRun[];
    unconfirmed: Unconfirmed[];
  } | null;
  marks: Record<string, Mark>;
  unread: UnreadPage[];
  /** Pages that the family kept although they are no bill. */
  kept: number[];
  readBy: ReadBy;
  /** Of the item list that the bill was checked with. The list itself is no part of any page. */
  itemsVersion: number;
  /** On photos, how the second looks ended where they did not: as the heading of the bill check says. */
  looks: "failed" | "open" | null;
};
