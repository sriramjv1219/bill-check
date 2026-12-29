import {
  checkScreen,
  place,
  say,
  sayCheck,
  type CheckBill,
  type NotRun,
} from "@bill-check/core";

const { checkNames, reasons } = checkScreen;

/** What could not be checked, one entry for each reason. A check that did not run is never passed over. */
export function notCheckedItems(notRun: NotRun[], { lines }: CheckBill) {
  const places = new Map(
    lines.map(({ id, page, serial, at }) => [id, place(page, serial, at)]),
  );
  // First what each check left out, then the checks that left out exactly the same are named together.
  type Left = {
    checkId: NotRun["checkId"];
    reason: NotRun["reason"];
    section?: string;
    pages: Set<number>;
    lines: Set<string>;
  };
  const perCheck = new Map<string, Left>();
  for (const { checkId, reason, pages, lineIds, section } of notRun) {
    const key = [checkId, reason, section ?? "", lineIds.length > 0].join("|");
    const item = perCheck.get(key) ?? {
      checkId,
      reason,
      section,
      pages: new Set<number>(),
      lines: new Set<string>(),
    };
    perCheck.set(key, item);
    for (const page of pages) item.pages.add(page);
    for (const id of lineIds) item.lines.add(places.get(id)!);
  }
  const found = new Map<
    string,
    { checks: string[]; reason: NotRun["reason"]; detail: string }
  >();
  for (const item of perCheck.values()) {
    const detail = [
      // For CAL-07 it names a part of the final figures, and not a section.
      item.section &&
        (item.checkId === "CAL-02"
          ? sayCheck.section(item.section)
          : (checkScreen.finalParts[item.section] ?? item.section)),
      item.lines.size
        ? sayCheck.where([...item.lines].join("; "))
        : [...item.pages]
            .sort((a, b) => a - b)
            .map(say.page)
            .join(", "),
    ]
      .filter(Boolean)
      .join(". ");
    const key = `${item.reason}|${detail}`;
    const same = found.get(key) ?? {
      reason: item.reason,
      detail,
      checks: [],
    };
    found.set(key, same);
    same.checks.push(checkNames[item.checkId]);
  }
  return [...found].map(([key, { checks, reason, detail }]) => ({
    key,
    checks: checks.join(", "),
    reason: reasons[reason],
    detail,
  }));
}

export function NotCheckedList({
  items,
}: {
  items: ReturnType<typeof notCheckedItems>;
}) {
  return (
    <ul className="grid gap-3 pt-2">
      {items.map(({ key, checks, reason, detail }) => (
        <li key={key} className="border-b pb-3">
          <p className="font-semibold">{checks}</p>
          <p>{reason}</p>
          {detail && (
            <p className="wrap-anywhere text-muted-foreground">{detail}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
