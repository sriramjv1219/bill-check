import type { PageRule } from "./types";

/** F4 S61: a page with text and no money figure, on which no row was read. */
export const notBill: PageRule = (pages) => {
  const page = pages.find((one) => one.noMoney && !one.kept);
  return page
    ? {
        ask: "not_bill",
        page: { file: page.file, at: page.at },
        number: page.number,
      }
    : null;
};
