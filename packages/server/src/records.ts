import { categories, checkIds, type JobReply } from "@bill-check/core";
import { items } from "@bill-check/core/items";
import {
  cityOf,
  isReaderVersion,
  mostFindings,
  mostLines,
  nextSteps,
  ratings,
  sources,
  tidyHospital,
  consentVersion,
  type SavedFinding,
  type SavedLine,
  type SavedRecord,
} from "@bill-check/core/record";
import { Refusal } from "./errors";

// What the server accepts of a record. It builds its own copy from the fields it knows, so a field it does not know is
// never stored. Anything of the wrong shape refuses the whole record. Nothing here is kept or logged.

/** A line keeps its number on the bill, so it can be past the count of the lines that are sent. */
const mostLineNumber = 32_767;

/** Where records are kept. On the live site this will be Supabase (F7 Q13). */
export type RecordStore = {
  /** False if a record with this code was already saved. */
  save: (record: SavedRecord, savedOn: string) => Promise<boolean>;
  /** False if no record has this code. */
  remove: (codeHash: string) => Promise<boolean>;
  /** Removes old records and adds the monthly totals, and says how many of each. */
  daily: (today: string) => Promise<JobReply>;
};

const refuse = (): never => {
  throw new Refusal("BAD_REQUEST");
};

type Fields = Record<string, unknown>;

const fields = (value: unknown): Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Fields)
    : refuse();

const list = (value: unknown, most: number): unknown[] =>
  Array.isArray(value) && value.length <= most ? value : refuse();

const whole = (value: unknown, least: number, most: number): number =>
  Number.isSafeInteger(value) &&
  (value as number) >= least &&
  (value as number) <= most
    ? (value as number)
    : refuse();

const money = (value: unknown) =>
  whole(value, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);

const text = (value: unknown, pattern: RegExp): string =>
  typeof value === "string" && pattern.test(value) ? value : refuse();

const oneOf = <T extends string>(value: unknown, all: readonly T[]): T =>
  all.includes(value as T) ? (value as T) : refuse();

const flag = (value: unknown): boolean =>
  typeof value === "boolean" ? value : refuse();

const empty = <T>(value: unknown, read: (value: unknown) => T): T | null =>
  value === null ? null : read(value);

/** A text that is not in our lists becomes empty, and the record is kept. */
const known = (value: unknown, find: (text: string) => string | null) =>
  typeof value === "string" ? find(value) : value === null ? null : refuse();

export const toCodeHash = (value: unknown): string =>
  text(value, /^[0-9a-f]{64}$/);

const maxInt = 2_147_483_647;

function toLine(value: unknown): SavedLine {
  const line = fields(value);
  return {
    line_no: whole(line.line_no, 1, mostLineNumber),
    category: oneOf(line.category, categories),
    item_id: known(line.item_id, (id) => (items.byId(id) ? id : null)),
    qty_milli: empty(line.qty_milli, (one) => whole(one, -maxInt, maxInt)),
    rate_paise: empty(line.rate_paise, money),
    amount_paise: money(line.amount_paise),
    corrected: flag(line.corrected),
  };
}

function toFinding(value: unknown): SavedFinding {
  const finding = fields(value);
  return {
    finding_no: whole(finding.finding_no, 1, mostFindings),
    check_id: oneOf(finding.check_id, checkIds),
    class: oneOf(finding.class, ["likely_error", "worth_asking"] as const),
    line_nos: list(finding.line_nos, mostLines).map((one) =>
      whole(one, 1, mostLineNumber),
    ),
    will_ask: empty(finding.will_ask, flag),
    at_stake_paise: empty(finding.at_stake_paise, money),
    rating: empty(finding.rating, (one) => oneOf(one, ratings)),
  };
}

const isRepeated = (numbers: number[]) =>
  new Set(numbers).size !== numbers.length;

export function toSavedRecord(body: Fields): SavedRecord {
  const lines = list(body.lines, mostLines).map(toLine);
  const findings = list(body.findings, mostFindings).map(toFinding);
  if (isRepeated(lines.map(({ line_no }) => line_no))) refuse();
  if (isRepeated(findings.map(({ finding_no }) => finding_no))) refuse();
  const pages = whole(body.pages, 1, 60);
  return {
    code_hash: toCodeHash(body.code_hash),
    consent_version: oneOf(body.consent_version, [consentVersion]),
    rules_version: text(body.rules_version, /^\d{1,6}$/),
    reader_version:
      typeof body.reader_version === "string" &&
      isReaderVersion(body.reader_version)
        ? body.reader_version
        : refuse(),
    source: oneOf(body.source, sources),
    hospital: known(body.hospital, tidyHospital),
    city: known(body.city, cityOf),
    bill_month: empty(body.bill_month, (one) =>
      text(one, /^(19|20)\d\d-(0[1-9]|1[0-2])-01$/),
    ),
    nights: empty(body.nights, (one) => whole(one, 0, 3650)),
    pages,
    pages_unread: whole(body.pages_unread, 0, pages),
    gross_paise: empty(body.gross_paise, money),
    usefulness: empty(body.usefulness, (one) => whole(one, 1, 5)),
    nps: empty(body.nps, (one) => whole(one, 0, 10)),
    next_step: empty(body.next_step, (one) => oneOf(one, nextSteps)),
    lines,
    findings,
  };
}
