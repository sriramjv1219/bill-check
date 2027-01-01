import type { Category } from "../categories";
import type { CheckId, FindingClass } from "../checks/types";

// The record without names that a family can agree to keep, as the phone sends it (design 03, "The saved record").
// It holds no item name, no printed row, no date and nothing that a family typed.

export const ratings = ["helpful", "not_helpful", "wrong"] as const;
export type Rating = (typeof ratings)[number];

export const nextSteps = [
  "ask_hospital",
  "pay",
  "get_help",
  "nothing",
  "other",
] as const;
export type NextStep = (typeof nextSteps)[number];

/** "What will you do next?", in the order of the screen. */
export const plans = [
  "desk",
  "letter",
  "itemised",
  "nothing",
  "unsure",
] as const;
export type Plan = (typeof plans)[number];

/** What each answer is saved as (design 05, "Before you go"). */
export const nextStepOf: Record<Plan, NextStep> = {
  desk: "ask_hospital",
  letter: "ask_hospital",
  itemised: "ask_hospital",
  nothing: "nothing",
  unsure: "other",
};

export const sources = ["pdf", "photo", "mixed"] as const;
export type Source = (typeof sources)[number];

export type SavedLine = {
  line_no: number;
  category: Category;
  item_id: string | null;
  qty_milli: number | null;
  rate_paise: number | null;
  amount_paise: number;
  corrected: boolean;
};

export type SavedFinding = {
  finding_no: number;
  check_id: CheckId;
  class: FindingClass;
  line_nos: number[];
  will_ask: boolean | null;
  at_stake_paise: number | null;
  rating: Rating | null;
};

export type SavedRecord = {
  code_hash: string;
  consent_version: string;
  rules_version: string;
  reader_version: string;
  source: Source;
  hospital: string | null;
  city: string | null;
  bill_month: string | null;
  nights: number | null;
  pages: number;
  pages_unread: number;
  gross_paise: number | null;
  usefulness: number | null;
  nps: number | null;
  next_step: NextStep | null;
  lines: SavedLine[];
  findings: SavedFinding[];
};

/** The words a family agreed to. It goes up when what is kept, or the sentences about it, change. */
export const consentVersion = "1";

export const mostLines = 2500;
export const mostFindings = 500;

/** Whether a store takes a record of this size. A family is not asked to save a bill that it cannot. */
export const fitsARecord = (lines: number, findings: number) =>
  lines <= mostLines && findings <= mostFindings;
