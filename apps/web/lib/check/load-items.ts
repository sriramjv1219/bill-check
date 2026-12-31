import type { Items } from "@bill-check/core";
import { siteAnswers, Updated } from "./updated";

/** A file of its own, because no page needs it to open. It can be gone after a release. */
function loader<T>(load: () => Promise<T>) {
  let loading: Promise<T> | undefined;
  return () =>
    (loading ??= load().catch(async (error) => {
      loading = undefined;
      throw (await siteAnswers()) ? new Updated() : error;
    }));
}

/** The list that names the items of a bill. */
export const loadItems = loader<Items>(() =>
  import("@bill-check/core/items").then(({ items }) => items),
);

/** F4: the rules for the pages. */
export const loadPageRules = loader(() => import("@bill-check/core/pages"));
