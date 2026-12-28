import { describe, expect, test } from "vitest";
import { categories, categoryOfSection } from "./categories";
import catalogue from "./data/catalogue.json" with { type: "json" };
import sections from "./data/sections.json" with { type: "json" };
import { items } from "./items";

const all = catalogue.items;
const idOf = (text: string) => items.find(text)?.id ?? null;

describe("S32.5 the item list", () => {
  test("has about 300 items and a version", () => {
    expect(all.length).toBeGreaterThanOrEqual(280);
    expect(all.length).toBeLessThanOrEqual(340);
    expect(Number.isInteger(items.version)).toBe(true);
  });

  test("has no prices, and nothing that is not in its type", () => {
    for (const { drug, ...item } of all) {
      expect(Object.keys(item)).toEqual(["id", "names", "category", "perDay"]);
      if (drug)
        expect(Object.keys(drug)).toEqual(["generic", "strength", "form"]);
    }
    const names = all.flatMap((item) => item.names);
    expect(names.filter((name) => /₹|\brs\b|price/i.test(name))).toEqual([]);
  });

  test("has no repeated name, number or medicine", () => {
    const plain = (text: string) =>
      text.toLowerCase().replace(/[^a-z0-9.%]/g, "");
    const repeated = (texts: string[]) =>
      texts.filter((text, i) => texts.indexOf(text) !== i);
    expect(repeated(all.map(({ id }) => id))).toEqual([]);
    expect(repeated(all.flatMap(({ names }) => names.map(plain)))).toEqual([]);
    expect(
      repeated(all.flatMap(({ drug }) => (drug ? [JSON.stringify(drug)] : []))),
    ).toEqual([]);
  });

  test("has only the 21 categories, and an item for each", () => {
    expect(categories).toHaveLength(21);
    expect(new Set(all.map(({ category }) => category))).toEqual(
      new Set(categories),
    );
    expect(Object.keys(sections)).toEqual([...categories]);
  });

  test("finds every item by each of its names", () => {
    for (const { id, names } of all)
      for (const name of names) expect(idOf(name), name).toBe(id);
  });
});

test("S32.1 a section heading gives the category, otherwise it is administration or other", () => {
  expect(categoryOfSection("Pharmacy")).toBe("medicines");
  expect(categoryOfSection("OT CHARGES")).toBe("operation_theatre");
  expect(categoryOfSection("Nursing & Daily Care")).toBe("nursing");
  // As a photo reader can see it.
  expect(categoryOfSection("Consumab1es")).toBe("consumables");
  expect(categoryOfSection("Wellness")).toBe("admin_other");
  expect(categoryOfSection("")).toBe("admin_other");
  expect(categoryOfSection(null)).toBe("admin_other");
});

test("S32.1 a heading that only looks like another one is not taken for it", () => {
  for (const heading of [
    "CT Charges",
    "ECG Charges",
    "OPD Charges",
    "BMW Charges",
    "Cardiology",
  ])
    expect(categoryOfSection(heading), heading).toBe("admin_other");
  expect(categoryOfSection("Room Charge")).toBe("room");
  expect(categoryOfSection("OT Chargcs")).toBe("operation_theatre");
  expect(categoryOfSection("Surgeon Fee")).toBe("surgeon");
});

describe("S32.2 the same item, printed in another way", () => {
  test.each([
    ["CompleteBloodCount", "complete-blood-count"],
    ["COMPLETE  BLOOD COUNT", "complete-blood-count"],
    ["Complete Blood Count (CBC)", "complete-blood-count"],
    ["Paracetamol 650 mg Tab", "paracetamol-650mg-tab"],
    ["Paracetamol650mgTab", "paracetamol-650mg-tab"],
    ["Tab. Paracetamol 650mg", "paracetamol-650mg-tab"],
    ["PARACETAMOL TABLETS IP 650 MG", "paracetamol-650mg-tab"],
    ["Chest X ray", "chest-x-ray"],
    ["Consultant Visit - Dr Test One", "consultant-visit"],
    ["ConsultantVisit-DrTestOne", "consultant-visit"],
    ["CONSULTANT VISIT (DR. TEST)", "consultant-visit"],
  ])("%s", (text, id) => expect(idOf(text)).toBe(id));
});

describe("S32.3 a medicine matches by its generic name, strength and form", () => {
  test("1g is 1000mg, and the order means nothing", () => {
    for (const same of [
      "Ceftriaxone 1g Inj",
      "Inj Ceftriaxone 1000 mg",
      "Ceftriaxone Injection 1 gm",
      "Inj.Ceftriaxone1g",
      "Ceftriaxone1gInj",
    ])
      expect(idOf(same), same).toBe("ceftriaxone-1g-inj");
  });

  test("another strength is another medicine", () => {
    expect(idOf("Ceftriaxone 500mg Inj")).toBe("ceftriaxone-500mg-inj");
    expect(idOf("Ceftriaxone 250mg Inj")).toBeNull();
    // Without its point, 2.5mg would be 25mg.
    expect(idOf("Salbutamol 2.5mg Neb")).toBe("salbutamol-2-5mg-neb");
    expect(idOf("Salbutamol 25mg Neb")).toBeNull();
  });

  test("so is another form, or none", () => {
    expect(idOf("Pantoprazole 40mg Inj")).not.toBe(
      idOf("Pantoprazole 40mg Tab"),
    );
    expect(idOf("Ceftriaxone 1g Tab")).toBeNull();
    expect(idOf("Ceftriaxone 1g")).toBeNull();
    expect(idOf("Ceftriaxone Inj")).toBeNull();
  });
});

describe("S32.4 a name that is only close is not matched", () => {
  test.each([
    "Complete Blood Count Extended",
    "Complet Blood Count",
    "Cefotaxime 1g Inj",
    "Ceftriaxone Sulbactam 1g Inj",
    "Syringe 15ml",
    "Wound - Dressing Room",
    "Consultant",
    "Dr Test One",
    "",
    "constructor",
  ])("%s", (text) => expect(idOf(text)).toBeNull());
});
