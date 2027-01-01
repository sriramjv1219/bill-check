import type { Why } from "./device-reading/ladder";
import type { ReadPage } from "./schema";

// What the phone and the server say to each other about reading.

export type Look = "first" | "retake" | "half" | "check" | "again";

/** A piece of the text of a PDF page, in % of the page. */
export type TextPiece = { n: number; text: string; x: number; y: number };

/** One page, or a part of it, that AI has to read. */
export type PageInput = { why: Why } & (
  | { look: "first"; kind: "text"; pieces: TextPiece[] }
  /** The picture is a JPEG, in base64. */
  | { look: "first" | "retake" | "half"; kind: "image"; jpeg: string }
  | {
      look: "check" | "again";
      kind: "image";
      jpeg: string;
      want: "rows" | "totals" | "dates";
      items: string[];
    }
);

/** True for the first AI request for a page. Any later one is an extra look. */
export type ReadRequest = PageInput & { firstForPage: boolean };

export type ErrorCode =
  | "BAD_TOKEN"
  | "BAD_REQUEST"
  | "PAGE_TOO_LARGE"
  | "NOT_A_BILL"
  | "UNREADABLE"
  | "PAGE_CUT_OFF"
  | "BAD_READING"
  | "DAILY_LIMIT"
  | "MONTHLY_LIMIT"
  | "COST_LIMIT"
  | "NO_LOOKS_LEFT"
  | "BUSY"
  | "SAVE_FAILED";

export type SessionReply = { token: string; expiresAt: string };
export type AllowanceReply = {
  pages: number;
  extraLooks: number;
  secondReader: "same" | "other";
};
export type ReadReply = {
  page: ReadPage;
  ai: { slot: "first" | "second"; tag: string };
};
export type ErrorReply = {
  error: { code: ErrorCode; retryAfterSeconds?: number };
};

/** F7: both answers of a save are "Saved" to the family. */
export type SaveReply = { status: "saved" | "already_saved" };
export type DeleteReply = { deleted: boolean };
export type JobReply = { removed: number; added: number };

/** The most pages that a bill can have. */
export const mostPages = 60;

/** The most one picture and one request can be, in bytes. */
export const mostPicture = 2.5 * 1024 * 1024;
export const mostRequest = 4 * 1024 * 1024;

/** Which reasons belong to which look. */
const forText: Why[] = [
  "no_columns",
  "incomplete_text",
  "pdf_failed",
  "setting",
];
const forPage: Why[] = [
  "no_columns",
  "device_unfit",
  "reader_failed",
  "too_slow",
  "too_doubtful",
  "missing_rows",
  "setting",
];
const forParts: Why[] = ["rows_disagree", "total_doubtful", "dates_doubtful"];
export const everyWhy = [
  ...new Set<Why>([...forText, ...forPage, ...forParts, "confirm"]),
];

export function isRightWhy(look: Look, kind: "text" | "image", why: Why) {
  if (kind === "text") return look === "first" && forText.includes(why);
  if (look === "check") return forParts.includes(why);
  if (look === "again") return [...forParts, "confirm"].includes(why);
  return forPage.includes(why);
}
