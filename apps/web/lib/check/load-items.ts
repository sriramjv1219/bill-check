import type { Items } from "@bill-check/core";
import { siteAnswers, Updated } from "./updated";

let loading: Promise<Items> | undefined;

/** Loads the list that names the items of a bill. It is a file of its own, because no page needs it to open. */
export const loadItems = () =>
  (loading ??= import("@bill-check/core/items").then(
    ({ items }) => items,
    async (error) => {
      loading = undefined;
      throw (await siteAnswers()) ? new Updated() : error;
    },
  ));
