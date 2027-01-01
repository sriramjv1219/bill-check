import type { notCheckedItems } from "@bill-check/core";

export { notCheckedItems } from "@bill-check/core";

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
