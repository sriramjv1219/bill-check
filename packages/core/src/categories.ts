import sections from "./data/sections.json" with { type: "json" };
import { isNamed } from "./device-reading/labels";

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

const headings = Object.entries(sections) as [Category, string[]][];

/** The category that a section heading stands for. A photo reader can have a letter of it wrong. */
export function categoryOfSection(section: string | null): Category {
  if (section)
    for (const loose of [false, true])
      for (const [category, names] of headings)
        if (isNamed(section, names, loose)) return category;
  return "admin_other";
}
