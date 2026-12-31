"use client";

import {
  day,
  checkScreen as words,
  papers,
  markKeys,
  place,
  points,
  quantity,
  rupees,
  say,
  sayCheck,
  saySecondLook,
  totalsBehind,
  whoToAsk,
  type CheckBill,
  type CheckLine,
  type Finding,
  type Mark,
  type Template,
} from "@bill-check/core";
import { Explained } from "@/components/explained";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { workedOutOf } from "./lines";
import { Row } from "./overview";
import { Problems } from "./problems";
import { check } from "./use-check";

export const titleOf = (finding: Finding, { lines }: CheckBill) =>
  lines.find(({ id }) => id === finding.lineIds[0])?.text ??
  words.totalTitles[finding.checkId]!;

export const sentencesOf = ({ cases }: Finding) =>
  cases.map(({ template, values }) =>
    points[template as Template].what(values),
  );

export const markOf = (
  marks: Record<string, Mark>,
  finding: Finding,
): Mark | undefined =>
  markKeys(finding)
    .map((key) => marks[key])
    .find(Boolean);

/** The class in words, never as a colour alone. */
export function Tags({ finding }: { finding: Finding }) {
  return (
    <span className="flex flex-wrap gap-2 font-semibold">
      <span className="rounded-md border px-2">
        {words.classes[finding.class]}
      </span>
      {finding.complex && (
        <span className="rounded-md border px-2">{words.complex}</span>
      )}
    </span>
  );
}

const unique = (all: string[]) => [...new Set(all)];

/** Everything about one point. */
export function FindingScreen({
  finding,
  bill,
  version,
  mark,
  onBack,
  onCorrect,
}: {
  finding: Finding;
  bill: CheckBill;
  version: number;
  mark: Mark | undefined;
  onBack: () => void;
  onCorrect: (line: CheckLine) => void;
}) {
  const lines = finding.lineIds.map((id) =>
    bill.lines.find((line) => line.id === id)!,
  );
  const of = finding.cases.map(({ template }) => points[template as Template]);
  const choice = (value: Mark, label: string) => (
    <Button
      size="touch"
      variant={mark === value ? "default" : "outline"}
      // No fade: halfway through it the words are too faint to read.
      className="border-input transition-none"
      aria-pressed={mark === value}
      // A second tap takes the mark away.
      onClick={() =>
        void check.mark(markKeys(finding), mark === value ? null : value)
      }
    >
      {mark === value && <span aria-hidden>✓&nbsp;</span>}
      {label}
    </Button>
  );
  return (
    <Screen
      heading={titleOf(finding, bill)}
      selectOnLoad
      step={3}
      onBack={onBack}
      actions={
        <Button size="touch" onClick={onBack}>
          {words.backToPoints}
        </Button>
      }
    >
      <Problems />
      <Tags finding={finding} />
      {sentencesOf(finding).map((sentence, i) => (
        <p key={i} className="wrap-anywhere">
          <Explained text={sentence} />
        </p>
      ))}
      <section className="grid gap-3 rounded-lg border p-4">
        {lines.length > 0 && (
          <>
            <h2 className="text-lg font-bold">{words.fromBill}</h2>
            <ul className="grid gap-3">
              {lines.map((line) => (
                <li key={line.id} className="grid gap-1 border-b pb-3">
                  <p className="font-semibold">
                    {place(line.page, line.serial, line.at)}
                    {line.corrected && `, ${words.correctedByYou}`}
                  </p>
                  <Row label={<Explained text={line.text} />}>
                    {line.amountPaise === null
                      ? say.notClear("amount")
                      : rupees(line.amountPaise)}
                  </Row>
                  {line.qtyMilli !== null && line.ratePaise !== null && (
                    <p className="text-muted-foreground tabular-nums">
                      {quantity(line.qtyMilli)} × {rupees(line.ratePaise)}
                    </p>
                  )}
                  {(line.from !== null || !!line.mrpPaise) && (
                    <p className="text-muted-foreground tabular-nums">
                      {[
                        line.from &&
                          words.lineDates(
                            day(line.from),
                            line.to && day(line.to),
                          ),
                        !!line.mrpPaise && words.lineMrp(rupees(line.mrpPaise)),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  {workedOutOf(line.readAs).map((one) => (
                    <p key={one} className="text-muted-foreground">
                      {one}
                    </p>
                  ))}
                  <Button
                    size="touch"
                    variant="outline"
                    className="justify-self-start border-input"
                    onClick={() => onCorrect(line)}
                  >
                    {words.correct}
                    <span className="sr-only">
                      {" "}
                      {place(line.page, line.serial, line.at)}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
        {lines.length === 0 &&
          totalsBehind(finding).map((name) => {
            const read = bill.totalsReadAs?.[name];
            return (
              read !== undefined && (
                <p key={name} className="text-muted-foreground">
                  {saySecondLook.totalWorkedOut(
                    name,
                    read === null ? null : rupees(read),
                  )}
                </p>
              )
            );
          })}
        {finding.atStakePaise !== 0 && (
          <Row strong label={words.atStake}>
            {rupees(finding.atStakePaise)}
          </Row>
        )}
      </section>
      <h2 className="text-xl font-bold">{words.why}</h2>
      {unique(of.map(({ why }) => why)).map((why) => (
        <p key={why}>
          <Explained text={why} />
        </p>
      ))}
      <h2 className="text-xl font-bold">{words.ask}</h2>
      {unique(of.map(({ ask }) => ask)).map((ask) => (
        <p key={ask} className="rounded-lg bg-muted p-3">
          {ask}
        </p>
      ))}
      <h2 className="text-xl font-bold">{words.paper}</h2>
      <p>
        <Explained text={papers[finding.checkId]} />
      </p>
      <h2 className="text-xl font-bold">{words.who}</h2>
      <p>{finding.complex ? whoToAsk.complex : whoToAsk.hospital}</p>
      <h2 className="text-xl font-bold">{words.marks}</h2>
      <div className="grid grid-cols-2 gap-2">
        {choice("ask", words.willAsk)}
        {choice("not_pursuing", words.notPursuing)}
      </div>
      <p className="text-muted-foreground">
        {sayCheck.version(finding.checkId, version)}
      </p>
    </Screen>
  );
}
