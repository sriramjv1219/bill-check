import type { BillRecord, PageRecord } from "../reading";

/**
 * A row is known by the number of its page and its place on it. When the family takes a page out or another photo of it,
 * the others can get other numbers, and what AI said of a page must stay with that page. What was said of a page that is
 * gone goes with it.
 */
export function renumbered(
  bill: BillRecord,
  pages: PageRecord[],
): { bill: BillRecord; pages: PageRecord[] } {
  const numberOf = (of: { file: number; at: number }) =>
    pages.findIndex(({ file, at }) => file === of.file && at === of.at) + 1;
  const onPage = (number: number) => (id: string) =>
    id.replace(/^\d+(?=\.)/, String(number));
  const { looks, edits } = bill;
  return {
    bill: {
      ...bill,
      ...(looks && {
        looks: looks.flatMap((look) => {
          const page = numberOf(look);
          if (!page) return [];
          const own = onPage(page);
          return [
            {
              ...look,
              page,
              ids: look.ids.map(own),
              around: look.around.map(own),
            },
          ];
        }),
      }),
      ...(edits && {
        edits: edits.map((edit) => {
          const page = numberOf(edit);
          return page && edit.row
            ? { ...edit, row: { ...edit.row, id: onPage(page)(edit.row.id) } }
            : edit;
        }),
      }),
    },
    pages: pages.map((page, i) => {
      const own = onPage(i + 1);
      return page.crops
        ? {
            ...page,
            crops: page.crops.map((crop) => ({
              ...crop,
              ids: crop.ids.map(own),
              around: crop.around.map(own),
              ...(crop.left && { left: crop.left.map(own) }),
            })),
          }
        : page;
    }),
  };
}
