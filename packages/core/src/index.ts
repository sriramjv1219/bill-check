export * from "./schema";
export { toPaise, toQuantity } from "./device-reading/figures";
export {
  finishPdfPage,
  readPdfPage,
  type PdfReading,
} from "./device-reading/read-pdf";
export {
  firstPage,
  layOut,
  readEntries,
  type Carry,
  type Entry,
} from "./device-reading/rows";
export { looksRead } from "./device-reading/labels";
export { say, wording } from "./wording";
import settings from "./data/reading.json" with { type: "json" };
/** The numbers that are tuned on real photos and phones. */
export { settings };
export { shown, shownName } from "./device-reading/compare";
export {
  readPhotoPage,
  type Ink,
  type PhotoReading,
} from "./device-reading/read-photo";
export * from "./device-reading/ladder";
export * from "./reading";
export * from "./bill";
export * from "./correction";
export * from "./terms";
export * from "./breakdown";
export { categories, type Category } from "./categories";
export type { CatalogueItem, Items } from "./items";
export { day, quantity, rupees } from "./show";
export { joinHalves } from "./halves";
export * from "./api";
export { toReadPage } from "./read-page-shape";
export * from "./checks/types";
export { canCheck, pdfPagesNotRead, toCheckBill } from "./checks/input";
export {
  amountInQuestion,
  markKeys,
  marksWithoutPage,
  runChecks,
  type Checked,
} from "./checks/run";
export { rulesFile } from "./checks/rules";
export { savingShortWords } from "./wording/saving-short";
export { checkScreen, sayCheck } from "./wording/check";
export {
  saySecondLook,
  sayUnconfirmed,
  secondLook,
} from "./wording/second-look";
export {
  papers,
  place,
  points,
  whoToAsk,
  type Template,
} from "./wording/points";
export * from "./photo/types";
export { isTrusted } from "./photo/votes";
export { seePage } from "./photo/see-page";
export { settleBill } from "./photo/settle-bill";
export { judge, type Judged, type Unconfirmed } from "./photo/judge";
export { cutOutOf, halvesOf, type CutOut } from "./photo/cut-outs";
export {
  looksToCome,
  nextStep,
  type BillState,
  type NextStep,
} from "./next-step";
export { readingsOfPage, seeBill } from "./photo/whole-bill";
export {
  afterLooks,
  askedSoFar,
  billStateOf,
  lookProgress,
  looksWanted,
  namesOf,
  type AfterLooks,
} from "./photo/after-looks";

export { totalsBehind } from "./photo/needs";
export { renumbered } from "./photo/renumber";
export * from "./pages/apply";
export type * from "./pages/types";
export type { Reply } from "./pages/flow";
// What the papers say is apart, at "@bill-check/core/papers", so that no page carries it. Here only what the
// screens of the bill check share with them.
export type * from "./papers/types";
export * from "./papers/points";
export { notCheckedItems } from "./papers/not-checked";
export { paperLinks } from "./wording/paper-links";
export type { Moment } from "./wording/moments";
export { countsAreOn, countStages } from "./record/counts-setting";
