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
  const found = new Map<
    string,
    {
      reason: NotRun["reason"];
      section?: string;
      checks: Set<string>;
      pages: Set<number>;
      lines: Set<string>;
    }
  >();
  for (const { checkId, reason, pages, lineIds, section } of notRun) {
    const key = `${reason}|${section ?? ""}|${lineIds.length > 0}`;
    const item = found.get(key) ?? {
      reason,
      section,
      checks: new Set<string>(),
      pages: new Set<number>(),
      lines: new Set<string>(),
    };
    found.set(key, item);
    item.checks.add(checkNames[checkId]);
    for (const page of pages) item.pages.add(page);
    for (const id of lineIds) item.lines.add(places.get(id)!);
  }
  return [...found].map(([key, item]) => ({
    key,
    checks: [...item.checks].join(", "),
    reason: reasons[item.reason],
    detail: [
      item.section && sayCheck.section(item.section),
      item.lines.size
        ? sayCheck.where([...item.lines].join("; "))
        : [...item.pages]
            .sort((a, b) => a - b)
            .map(say.page)
            .join(", "),
    ]
      .filter(Boolean)
      .join(". "),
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
