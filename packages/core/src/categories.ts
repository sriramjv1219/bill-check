import sections from "./data/sections.json" with { type: "json" };
import { alike } from "./device-reading/columns";
import { simple } from "./device-reading/labels";

/** The 21 approved groups. The order decides only between two groups of the same size. */
export const categories = [
  "room",
  "icu",
  "nursing",
  "diet",
  "doctor_visits",
  "surgeon",
  "anaesthesia",
  "operation_theatre",
  "procedures",
  "laboratory",
  "imaging",
  "medicines",
  "consumables",
  "implants",
  "blood",
  "oxygen_ventilator",
  "equipment",
  "physiotherapy",
  "emergency_ambulance",
  "package",
  "admin_other",
] as const;
export type Category = (typeof categories)[number];

/**
 * What a heading is about. "Charges" and "Fees" are on so many of them that they would make "CT Charges" look like
 * "OT Charges".
 */
const subject = (heading: string) =>
  simple(heading)
    .split(" ")
    .filter((word) =>
      ["charge", "charges", "fee", "fees"].every(
        (one) => alike(word, one) < 0.7,
      ),
    )
    .join("");

const headings = (Object.entries(sections) as [Category, string[]][]).flatMap(
  ([category, names]) =>
    names.map((name) => ({ category, subject: subject(name) })),
);

/**
 * The category that a section heading stands for. A photo reader can have a letter of a long word wrong. Two short
 * words that differ in a letter are two things.
 */
export function categoryOfSection(section: string | null): Category {
  const found = subject(section ?? "");
  // Two texts of very different length are never alike, and to compare them takes long.
  const canBe = ({ length }: string) =>
    Math.min(length, found.length) >= 0.85 * Math.max(length, found.length);
  const known =
    headings.find(({ subject }) => subject === found) ??
    headings.find(
      ({ subject }) => canBe(subject) && alike(subject, found) >= 0.85,
    );
  return known?.category ?? "admin_other";
}
