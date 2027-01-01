import type { Category } from "../categories";
import { amountInQuestion } from "../checks/run";
import type { CheckId } from "../checks/types";
import { rulesFile } from "../checks/rules";
import { day, rupees } from "../show";
import { say } from "../wording";
import { checkScreen } from "../wording/check";
import { paperWords, sayPapers } from "../wording/papers";
import { papers as paperFor, whoToAsk } from "../wording/points";
import { sayUnconfirmed, secondLook } from "../wording/second-look";
import { lineBlocks } from "./lines";
import { moneyBlocks } from "./money";
import { notCheckedItems } from "./not-checked";
import { line, stayOf } from "./parts";
import { asksOf, markOf, textOf } from "./points";
import type { Block, Paper, PaperInput, UnreadPage } from "./types";

const words = paperWords.report;

const why: Record<UnreadPage["why"], (page: number) => string> = {
  failed: sayPapers.failed,
  partly: sayPapers.partly,
  not_sent: sayPapers.notSent,
  stopped: sayPapers.stopped,
  skipped: sayPapers.skipped,
};

/** F6 S67.3: every page that was not read, a missing page, and the total. */
function notReadOf({ result, unread, kept }: PaperInput): string[] {
  // The printed numbers skip one only for a page that is not there at all. A page that failed has none.
  const missing =
    !!result &&
    (result.checkBill.pageNumbersSkip ||
      (!unread.length &&
        result.notRun.some(({ reason }) => reason === "missing_page")));
  return [
    ...unread.map(({ page, why: reason }) => why[reason](page)),
    ...(missing ? [words.missing] : []),
    ...(result && !result.bill.total
      ? // F6 Q13: assumed. Said as the bill check says it, also where nobody knows which page had the total.
        [unread.length ? words.totalPageNotRead : words.totalNotRead]
      : []),
    ...kept.map(say.pageKept),
  ];
}

function headingOf({ result, looks }: PaperInput) {
  const findings = result?.findings ?? [];
  if (findings.length) return null;
  if (looks === "failed") return secondLook.notFinished;
  const part =
    !result ||
    looks === "open" ||
    result.checkBill.gapPages.length > 0 ||
    result.checkBill.unreadRows.length > 0 ||
    result.checkBill.repeatedPages ||
    result.checkBill.pageNumbersSkip;
  return part ? checkScreen.nonePart : checkScreen.none;
}

/** The checks that look at the rows of one category only. */
const onlyRows: Partial<Record<CheckId, Category>> = {
  "RX-01": "medicines",
  "CON-04": "consumables",
};

/** False for a check that could not run at all: as a whole, on any of its parts, or on any of its rows. */
function couldRun(
  checkId: CheckId,
  { notRun, checkBill }: NonNullable<PaperInput["result"]>,
) {
  const own = notRun.filter((one) => one.checkId === checkId);
  // Without rows and without a part, it is the whole check, whatever pages are named.
  if (own.some(({ lineIds, section }) => !lineIds.length && !section))
    return false;
  const parts = new Set(own.flatMap(({ section }) => section ?? []));
  // CAL-07 has two parts: the amount to pay and the balance.
  if (checkId === "CAL-07") return parts.size < 2;
  if (checkId === "CAL-02" && parts.size) {
    const printed = checkBill.subtotals.flatMap(({ section }) =>
      checkBill.lines.some((line) => line.section === section)
        ? (section ?? [])
        : [],
    );
    return printed.some((section) => !parts.has(section));
  }
  const left = new Set(own.flatMap(({ lineIds }) => lineIds));
  const rows = checkBill.lines.filter(
    ({ category }) => !onlyRows[checkId] || category === onlyRows[checkId],
  );
  return !left.size || rows.some(({ id }) => !left.has(id));
}

export function toReport(input: PaperInput): Paper {
  const { result, marks, hospital, admitted, discharged, nights } = input;
  const findings = result?.findings ?? [];
  const blocks: Block[] = [{ is: "title", text: paperWords.names.report }];
  const part = (i: number) => {
    if (i) blocks.push({ is: "rule" });
    blocks.push({ is: "heading", text: words.parts[i]! });
  };
  const text = (text: string, more?: Partial<Extract<Block, { is: "text" }>>) =>
    blocks.push({ is: "text", text, ...more });

  part(0);
  text(hospital ?? `${paperWords.text.hospital}: ${line}`);
  text(
    admitted && discharged
      ? say.stay(day(admitted), day(discharged), nights)
      : `${paperWords.text.stay}: ${stayOf(input)}`,
  );
  const amount = result
    ? amountInQuestion(findings, result.checkBill.lines)
    : 0;
  text(
    headingOf(input) ??
      sayPapers.totals(findings.length, amount > 0 ? rupees(amount) : null),
  );
  // Before the list of pages, which can be long: the limits are always on page 1.
  text(`${words.limitsHeading} ${words.limits}`, { strong: true });
  for (const sentence of notReadOf(input)) text(sentence);

  part(1);
  if (result) blocks.push(...moneyBlocks(result.bill));

  part(2);
  if (findings.length)
    blocks.push({
      is: "numbered",
      items: findings.map((finding) => {
        const mark = markOf(marks, finding);
        const tags = [
          checkScreen.classes[finding.class],
          finding.complex && checkScreen.complex,
        ]
          .filter(Boolean)
          .join(", ");
        const markWords =
          mark === "ask"
            ? ` ${checkScreen.willAsk}.`
            : mark
              ? ` ${checkScreen.notPursuing}.`
              : "";
        return {
          text: `${tags}. ${textOf(finding)} ${asksOf(finding).join(" ")}${markWords}`,
          after: [
            sayPapers.evidence(
              finding.atStakePaise === 0 ? null : rupees(finding.atStakePaise),
              paperFor[finding.checkId],
            ),
            finding.complex ? whoToAsk.complex : whoToAsk.hospital,
          ].join(" "),
        };
      }),
    });
  else if (input.looks === "failed") text(`${headingOf(input)}.`);
  else text(`${headingOf(input)}. ${checkScreen.notConfirm}`);

  part(3);
  if (result) blocks.push(...lineBlocks(result.bill));

  part(4);
  const notRun = result ? notCheckedItems(result.notRun, result.checkBill) : [];
  const ran = result
    ? rulesFile.rules
        .filter(
          ({ checkId, setting }) =>
            setting === "live" && couldRun(checkId, result),
        )
        .map(({ checkId }) => checkScreen.checkNames[checkId])
    : [];
  if (ran.length) {
    text(words.ran, { strong: true });
    blocks.push({ is: "list", items: ran });
  }
  const open = [
    ...notReadOf(input),
    ...notRun.map(({ checks, reason, detail }) =>
      [`${checks}: ${reason}`, detail].filter(Boolean).join(" "),
    ),
    ...new Set((result?.unconfirmed ?? []).map(sayUnconfirmed)),
  ];
  if (open.length) {
    text(words.notDone, { strong: true });
    blocks.push({ is: "list", items: open });
  }

  part(5);
  // F6 Q12: assumed. The next steps speak of questions, and here there are none.
  text(
    result?.findings.length
      ? paperWords.papers.next[input.moment]
      : paperWords.summary.none,
  );

  part(6);
  text(
    [
      sayPapers.versions(rulesFile.version, input.itemsVersion),
      words.readBy[input.readBy],
      words.made,
    ].join(" "),
  );
  return { kind: "report", blocks };
}
