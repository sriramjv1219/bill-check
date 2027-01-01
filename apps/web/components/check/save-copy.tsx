"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { type Items } from "@bill-check/core";
import { savingWords } from "@bill-check/core/saving-words";
import { paperWords } from "@bill-check/core/papers";
import { inGroups } from "@bill-check/core/record-code";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { ReadingView } from "@/lib/check/reading";
import { saveCopy } from "@/lib/check/saving";
import { DeletionCode } from "./deletion-code";
import { Problems } from "./problems";
import { check } from "./use-check";

const { save: words, failed: failure, code: codeWords } = savingWords;

/**
 * F7 S77, S78: the question whether we may keep a copy, then the code of the copy. Which of them is shown follows from
 * what is locked on the phone, so a reload shows the same.
 */
export function SaveCopy({
  reading: { bill },
  items,
}: {
  reading: ReadingView;
  items: Items;
}) {
  // F7 Q7: assumed. The tick is not remembered.
  const [agreed, setAgreed] = useState(false);
  const [unticked, setUnticked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const tick = useRef<HTMLElement>(null);
  const message = useId();
  // The app keeps a page as it was when a family leaves it. After a copy was deleted from another page, nothing is
  // still ticked here.
  useLayoutEffect(
    () => () => {
      setAgreed(false);
      setUnticked(false);
      setFailed(false);
    },
    [],
  );

  const save = async () => {
    setSaving(true);
    const saved = await saveCopy(check, items);
    setSaving(false);
    setFailed(!saved);
  };

  if (bill.copy?.state === "saved") return <Code code={bill.copy.code} />;

  const finish = () => void check.finish();

  // S78.5: no second copy is offered once this one was deleted.
  if (bill.copy?.state === "deleted")
    return (
      <Screen
        key="deleted"
        heading={savingWords.delete.done}
        selectOnLoad
        step={5}
        actions={
          <Button size="touch" onClick={finish}>
            {paperWords.leaving.finish}
          </Button>
        }
      >
        <Problems />
        <p>{savingWords.delete.nothing}</p>
      </Screen>
    );
  const back = () => void check.openPaper("leaving");

  // A try again stays on this screen until it is answered.
  if (failed || (!saving && bill.copy?.state === "sent"))
    return (
      <Screen
        key="failed"
        heading={failure.heading}
        selectOnLoad
        step={5}
        onBack={saving ? undefined : back}
        actions={
          <>
            <p role="status" className="empty:hidden">
              {saving && words.saving}
            </p>
            <Button
              size="touch"
              disabled={saving}
              onClick={() => {
                setFailed(true);
                void save();
              }}
            >
              {failure.again}
            </Button>
            <Button
              size="touch"
              variant="outline"
              disabled={saving}
              onClick={finish}
            >
              {failure.finish}
            </Button>
          </>
        }
      >
        <Problems />
        <p>{failure.text}</p>
        {/* F7 Q1: assumed. */}
        {bill.copy?.state === "sent" && (
          <>
            <p>{failure.unsure}</p>
            <DeletionCode code={bill.copy.code} />
          </>
        )}
      </Screen>
    );

  return (
    <Screen
      key="question"
      heading={words.heading}
      selectOnLoad
      step={5}
      onBack={saving ? undefined : back}
      actions={
        <>
          <p role="status" className="empty:hidden">
            {saving && words.saving}
          </p>
          <Button
            size="touch"
            disabled={saving}
            onClick={() => {
              if (agreed) return void save();
              setUnticked(true);
              tick.current?.focus();
            }}
          >
            {words.save}
          </Button>
          <Button
            size="touch"
            variant="outline"
            disabled={saving}
            onClick={finish}
          >
            {words.skip}
          </Button>
        </>
      }
    >
      <Problems />
      <p>{words.why}</p>
      <section className="grid gap-1 rounded-lg border p-4">
        <h2 className="font-semibold">{words.keptHeading}</h2>
        <p>{words.kept}</p>
      </section>
      <section className="grid gap-1 rounded-lg border p-4">
        <h2 className="font-semibold">{words.neverHeading}</h2>
        <p>{words.never}</p>
      </section>
      <p>{words.until}</p>
      {unticked && !agreed && (
        <p id={message} role="alert" className="font-semibold">
          {words.tick}
        </p>
      )}
      <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-input px-4 py-3">
        <Checkbox
          className="mt-0.5 size-5"
          ref={tick}
          checked={agreed}
          disabled={saving}
          onCheckedChange={setAgreed}
          {...(unticked &&
            !agreed && {
              "aria-invalid": true,
              "aria-describedby": message,
            })}
        />
        <span>{words.agree}</span>
      </label>
    </Screen>
  );
}

/** S78: the code, which is the only way to delete the copy early. */
function Code({ code }: { code: string }) {
  const [copied, setCopied] = useState<boolean>();
  return (
    <Screen
      key="code"
      heading={codeWords.heading}
      selectOnLoad
      step={5}
      actions={
        <Button size="touch" onClick={() => void check.finish()}>
          {codeWords.finish}
        </Button>
      }
    >
      <Problems />
      <p>{codeWords.only}</p>
      <h2 className="sr-only">{codeWords.name}</h2>
      <DeletionCode code={code} />
      <Button
        size="touch"
        variant="outline"
        className="border-input"
        onClick={() =>
          // Some browsers have no clipboard for a page, or refuse it.
          Promise.resolve()
            .then(() => navigator.clipboard.writeText(inGroups(code)))
            .then(
              () => setCopied(true),
              () => setCopied(false),
            )
        }
      >
        {codeWords.copy}
      </Button>
      <p role="status" className="empty:hidden">
        {copied !== undefined &&
          (copied ? codeWords.copied : codeWords.notCopied)}
      </p>
      <p className="text-muted-foreground">{codeWords.how}</p>
    </Screen>
  );
}
