import { toCheckBill } from "../checks/input";
import {
  inGroups,
  inOrder,
  runChecks,
  runEach,
  type Checked,
} from "../checks/run";
import { rulesFile } from "../checks/rules";
import { placeOf } from "../checks/shared";
import type { CheckBill, CheckId, Finding, NotRun } from "../checks/types";
import { toMoney } from "../device-reading/figures";
import settings from "../data/reading.json" with { type: "json" };
import type { Items } from "../items";
import {
  isCounted,
  type BillRecord,
  type LookTarget,
  type PageRecord,
} from "../reading";
import type { TotalName } from "../schema";
import { doubtsOf, type Evidence } from "./evidence";
import { guard } from "./guard";
import { figureOf, matchRows } from "./match-ai";
import { needsOf, rowOfLine, type Need, type NeedName } from "./needs";
import { strengthOf } from "./strength";
import { isSameHeading, sameNumber } from "./drafts";
import type { SeenPage, SeenRow, SeenTotal } from "./types";
import { pairsOf, versionsOf, worstOf } from "./versions";
import { seeBill } from "./whole-bill";

// The points of a bill, with what a photo is worth: which points hold, which are only possible, and what has to be
// looked at again. Only a point that rests on trusted figures is shown.

/** A possible point that is left out, and the first thing on the bill that keeps it out. Never an amount. */
export type Unconfirmed = {
  checkId: CheckId;
  what: NeedName | "slip";
  page: number;
  /** Null for a total, and for what stands at the top of the bill. */
  row: { serial: number | null; at: number } | null;
  total?: TotalName | "subtotal" | "receipt";
};

export type Judged = {
  seen: SeenPage[] | null;
  checkBill: CheckBill;
  findings: Finding[];
  notRun: NotRun[];
  unconfirmed: Unconfirmed[];
  /** Points that can still change, for the first look. They are never in a download or a letter. */
  possible: (Finding & { mayLeave: false })[];
  evidence: Evidence;
};

type Version = { pages: SeenPage[]; bill: CheckBill; checked: Checked };

const mostOutside = 3;

/** More than three charges outside the stay on photos: a misread date is more likely. */
function withoutManyOutside(checked: Checked, pages: SeenPage[]): Checked {
  const isOutside = ({ checkId }: Finding) => checkId === "LOS-03";
  const ids = checked.findings
    .filter(isOutside)
    .flatMap(({ lineIds }) => lineIds);
  const onPhoto = ids.filter((id) => !rowOfLine(pages, id).exact);
  if (onPhoto.length <= mostOutside) return checked;
  return {
    findings: checked.findings.filter((one) => !isOutside(one)),
    notRun: [
      ...checked.notRun,
      {
        checkId: "LOS-03",
        reason: "dates_unknown",
        pages: [...new Set(ids.map((id) => rowOfLine(pages, id).page))],
        lineIds: ids,
      },
    ],
  };
}

/** The values of a sentence that only say where something is. A row that is left out moves them. */
const ofPlace = ["place", "other", "page", "a", "b", "item"];
const sameAs = ({ checkId, lineIds, atStakePaise, cases }: Finding) =>
  JSON.stringify([
    checkId,
    lineIds,
    atStakePaise,
    cases.map(({ template, values }) => [
      template,
      Object.entries(values).filter(([name]) => !ofPlace.includes(name)),
    ]),
  ]);
const keyOf = ({ checkId, key, lineIds }: Finding) =>
  lineIds.length ? `${checkId}@${lineIds.join()}` : key;

/** The point with its lines as they are shown. A version can have fewer rows, so that another one is "line 2" there. */
function asShown(
  finding: Finding,
  { pages, bill }: Version,
  shown: Map<string, string>,
  now: CheckBill,
): Finding {
  const idOf = (id: string) => shown.get(rowOfLine(pages, id).id)!;
  const lines = new Map(now.lines.map((line) => [line.id, line]));
  const placed = new Map(
    bill.lines.map((line) => [
      placeOf(line),
      placeOf(lines.get(idOf(line.id))!),
    ]),
  );
  return {
    ...finding,
    lineIds: finding.lineIds.map(idOf),
    places: finding.lineIds.map((id) => {
      const { page, serial, at } = lines.get(idOf(id))!;
      return { page, serial, at };
    }),
    perLine: Object.fromEntries(
      Object.entries(finding.perLine).map(([id, paise]) => [idOf(id), paise]),
    ),
    cases: finding.cases.map((one) => ({
      ...one,
      lineIds: one.lineIds.map(idOf),
      values: Object.fromEntries(
        Object.entries(one.values).map(([name, value]) => [
          name,
          name === "place" || name === "other"
            ? (placed.get(value) ?? value)
            : value,
        ]),
      ),
    })),
  };
}

/**
 * What AI said when it was asked to confirm this row. Null: it was not asked, or it is not back yet. A look that failed
 * says nothing about the row: then only the point that waits for it is left out.
 */
function confirmation({ looks = [] }: BillRecord, row: SeenRow) {
  const look = looks.find(
    ({ why, ids, state }) =>
      why === "confirm" && ids.includes(row.id) && state !== "sent",
  );
  if (!look) return null;
  if (look.state === "failed") return "missing";
  const read = look.reading?.rows ?? [];
  const at = matchRows([row], read).indexOf(0);
  return at >= 0 &&
    (["qty", "rate", "amount"] as const).every((name) => {
      const figure = row.figures[name];
      const again = figureOf(name, read[at]![name]);
      // Only the amount has to be there. Another figure must not be different.
      return name === "amount"
        ? again === figure?.value
        : again === null || again === figure?.value;
    })
    ? "same"
    : "different";
}

/** The same for a total. An answer without it says nothing about it: then the point is only not confirmed. */
function totalConfirmation({ looks = [] }: BillRecord, total: SeenTotal) {
  const look = looks.find(
    ({ why, ids, state }) =>
      why === "confirm" && ids.includes(total.id) && state !== "sent",
  );
  if (!look) return null;
  const { name, of, part, figure } = total;
  const {
    totals = {},
    parts = [],
    subtotals = [],
    receipts = [],
  } = look.reading ?? {};
  const read =
    name === "subtotal"
      ? subtotals
          .filter(({ section }) => isSameHeading(section ?? "", of ?? ""))
          .map(({ amount }) => amount)
      : name === "receipt"
        ? receipts
            .filter(({ ref }) => sameNumber(ref ?? "") === sameNumber(of ?? ""))
            .map(({ amount }) => amount)
        : [
            ...(part ? [] : [totals[name] ?? null]),
            ...parts.flatMap((one) => (one.name === name ? one.amount : [])),
          ];
  const printed = read.flatMap((text) => toMoney(text) ?? []);
  if (!printed.length) return "missing";
  return printed.some(
    (paise) => Math.abs(paise) === Math.abs(figure.value ?? NaN),
  )
    ? "same"
    : "different";
}

/** Two readings can make one point in two ways, such as 6 or 7 days. Only the first of them counts. */
const oneOfEach = (findings: Finding[]) =>
  findings.filter(
    ({ key, lineIds }, i) =>
      !findings
        .slice(0, i)
        .some(
          (one) =>
            one.key === key && one.lineIds.some((id) => lineIds.includes(id)),
        ),
  );

type Verdict = {
  finding: Finding;
  needs: Need[];
  is: "shown" | "dropped" | "to_confirm";
  /** Only a look of AI is missing for "Likely error". */
  wantsLook?: boolean;
};

/** Null if the bill lacks what the checks need. */
export function judge(
  record: BillRecord,
  records: PageRecord[],
  items: Items,
  /** Only the simulation switches it on. */
  photoTestPassed: boolean = settings.photoTestPassed,
): Judged | null {
  // F4 S64.3: an added page that is not read yet is not judged.
  records = records.filter((page, i) => isCounted(record, page, i + 1));
  const seen = seeBill(record, records, items);
  const run = (pages: SeenPage[] | null): Version | null => {
    const bill = toCheckBill(record, records, items, pages);
    if (!bill) return null;
    const checked = pages ? runEach(bill) : runChecks(bill);
    return {
      pages: pages ?? [],
      bill,
      checked: pages ? withoutManyOutside(checked, pages) : checked,
    };
  };
  const now = run(seen);
  if (!now) return null;
  const { bill, checked } = now;
  if (!seen)
    return {
      seen,
      checkBill: bill,
      ...checked,
      unconfirmed: [],
      possible: [],
      evidence: {
        pages: new Map(),
        doubtful: [],
        toConfirm: [],
        unsettled: new Set(),
      },
    };

  const shown = new Map(
    seen.flatMap(({ number, rows }) =>
      rows.map(({ id }, i): [string, string] => [id, `${number}.${i + 1}`]),
    ),
  );
  const found = (version: Version) =>
    version.checked.findings.map((finding) =>
      asShown(finding, version, shown, bill),
    );
  const versions = versionsOf(seen).map((pages) => found(run(pages)!));
  const held = versions.map((findings) => new Set(findings.map(sameAs)));
  const { dearer, aboveMrp, longest } = worstOf(seen);
  const inAny = (versions: SeenPage[][], ...checkIds: Finding["checkId"][]) =>
    versions
      .flatMap((pages) => found(run(pages)!))
      .filter(({ checkId }) => checkIds.includes(checkId));
  const [twice, twoRates] = pairsOf(seen).map((pages) => found(run(pages)!));

  const corrected = Object.keys(record.corrected ?? {});
  const { allowancePaise } = rulesFile.rules.find(
    ({ checkId }) => checkId === "CAL-01",
  )!;
  const verdicts = checked.findings.map((finding): Verdict => {
    const needs = needsOf(finding, seen, corrected, bill);
    const isHeld = held.every((version) => version.has(sameAs(finding)));
    const soft = (is: Verdict["is"], one: Finding = finding) => ({
      finding: one,
      needs,
      is,
    });
    if (!isHeld || !needs.every(({ isSure }) => isSure)) return soft("dropped");
    // A point follows its weakest page.
    if (!needs.some(({ photo }) => photo)) return soft("shown");
    const rows = finding.lineIds.map((id) => rowOfLine(seen, id));
    const said = rows.length
      ? rows
          .filter(({ exact }) => !exact)
          .map((row) => confirmation(record, row))
      : needs.flatMap(({ total, photo }) =>
          total && photo ? [totalConfirmation(record, total)] : [],
        );
    const isConfirmed = said.length > 0 && said.every((one) => one === "same");
    if (said.includes("different")) return soft("dropped");
    if (finding.checkId === "CAL-01") {
      const answers = finding.lineIds.map((id, i) =>
        rows[i]!.exact
          ? "show"
          : guard(
              bill,
              bill.lines.find((line) => line.id === id)!,
              rows[i]!,
              seen,
              allowancePaise,
            ),
      );
      if (answers.includes("drop")) return soft("dropped");
      if (answers.includes("confirm") && !isConfirmed)
        return soft(
          said.every((one) => one !== null) ? "dropped" : "to_confirm",
        );
    }
    const strength = strengthOf(
      finding,
      bill,
      seen,
      needs,
      isConfirmed,
      photoTestPassed,
    );
    return {
      finding: { ...finding, class: strength.class },
      needs,
      is: "shown",
      wantsLook: strength.needsLook,
    };
  });

  const sure = verdicts.filter(({ is }) => is === "shown");
  const known = new Set(sure.map(({ finding }) => keyOf(finding)));
  const isKnown = (finding: Finding) =>
    known.has(keyOf(finding)) ||
    (finding.lineIds.length > 0 &&
      sure.some(
        (one) =>
          one.finding.checkId === finding.checkId &&
          finding.lineIds.every((id) => one.finding.lineIds.includes(id)),
      ));
  const open = new Map<string, Finding>();
  for (const finding of [
    ...verdicts.map(({ finding }) => finding),
    ...versions.flat(),
    ...inAny(dearer, "CAL-01"),
    ...inAny(aboveMrp, "RX-01", "CON-04"),
    ...inAny(longest, "LOS-01", "ROOM-OVERLAP", "DAILY-EXCESS"),
    ...twice!.filter(({ checkId }) => checkId === "DUP-01"),
    ...twoRates!.filter(({ checkId }) => ["RX-03", "RM-02"].includes(checkId)),
  ])
    if (!isKnown(finding) && !open.has(keyOf(finding)))
      open.set(keyOf(finding), { ...finding, class: "worth_asking" });
  const left = [...open.values()].map((finding) => ({
    finding,
    needs: needsOf(finding, seen, corrected, bill),
  }));

  const findings = inGroups(sure.map(({ finding }) => finding))
    .sort(inOrder)
    .map((finding) => ({
      ...finding,
      rowIds: finding.lineIds.map((id) => rowOfLine(seen, id).id),
    }));
  const toConfirm = verdicts.filter(
    ({ is, wantsLook }) => is === "to_confirm" || wantsLook,
  );
  return {
    seen,
    checkBill: bill,
    findings,
    notRun: checked.notRun,
    unconfirmed: listOf(left, bill, shown),
    possible: inGroups(
      oneOfEach([
        ...sure.map(({ finding }) => finding),
        ...left.map(({ finding }) => finding).sort(inOrder),
      ]),
    )
      .map((finding) => ({ ...finding, mayLeave: false as const }))
      .sort(inOrder),
    evidence: {
      ...doubtsOf(
        records,
        seen,
        left.flatMap(({ needs }) => needs),
        corrected,
      ),
      toConfirm: targetsOf(toConfirm, seen),
    },
  };
}

/** One request for each page. */
function targetsOf(verdicts: Verdict[], seen: SeenPage[]): LookTarget[] {
  const rows = verdicts.flatMap(({ finding }) =>
    finding.lineIds
      .map((id) => rowOfLine(seen, id))
      .filter(({ exact }) => !exact),
  );
  const totals = verdicts.flatMap(({ finding, needs }) =>
    finding.lineIds.length
      ? []
      : needs.flatMap(({ total, photo }) => (total && photo ? [total] : [])),
  );
  const byPage = (
    want: "rows" | "totals",
    all: { page: number; id: string }[],
  ) =>
    [...new Set(all.map(({ page }) => page))].map((page): LookTarget => ({
      page,
      want,
      why: "confirm",
      ids: [
        ...new Set(all.flatMap((one) => (one.page === page ? one.id : []))),
      ],
    }));
  return [...byPage("rows", rows), ...byPage("totals", totals)];
}

/** What could not be confirmed, each place once for a check. */
function listOf(
  left: { finding: Finding; needs: Need[] }[],
  { lines }: CheckBill,
  shown: Map<string, string>,
): Unconfirmed[] {
  const byId = new Map(lines.map((line) => [line.id, line]));
  const list = left.map(({ finding, needs }): Unconfirmed => {
    const unsure = needs.filter(({ isSure }) => !isSure);
    // A figure says more than that the row was seen only once.
    const need = unsure.find(({ name }) => name !== "row") ?? unsure[0];
    const id = need?.row ? shown.get(need.row.id) : finding.lineIds[0];
    const line = need && !need.row ? undefined : byId.get(id ?? "");
    return {
      checkId: finding.checkId,
      what: !need || need.name === "row" ? "slip" : need.name,
      page: need?.page ?? line?.page ?? needs[0]!.page,
      row: line ? { serial: line.serial, at: line.at } : null,
      ...(need?.total && { total: need.total.name }),
    };
  });
  return [...new Map(list.map((one) => [JSON.stringify(one), one])).values()];
}
