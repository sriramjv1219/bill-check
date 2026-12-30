import {
  newPage,
  seePage,
  settleBill,
  type AiReading,
  type PageRecord,
  type PhotoReading,
  type SeenPage,
} from "@bill-check/core";
import { items } from "@bill-check/core/items";

// A made-up photo bill after all decisions of F5, from what the phone read and what AI saw.

export const photoRecord = (at: number, photo: PhotoReading): PageRecord => ({
  ...newPage(at, 1, "photo"),
  photo,
  results: { O1: { ok: !photo.why, why: photo.why } },
});

export function settledPhotos(
  readings: PhotoReading[],
  ai: (page: number) => AiReading[] = () => [],
): SeenPage[] {
  let before: string | null = null;
  return settleBill(
    readings.map((reading, i) => {
      const page = seePage(
        i + 1,
        photoRecord(i + 1, reading),
        ai(i + 1),
        before,
        (name) => !!items.find(name),
      );
      before = page.rows.at(-1)?.section.value ?? before;
      return page;
    }),
  );
}
