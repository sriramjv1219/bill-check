"use client";

import { useLayoutEffect, useState } from "react";
import { savingWords, wording } from "@bill-check/core";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DeletionCode } from "./check/deletion-code";
import { check, useCheck } from "./check/use-check";
import { DialogBox } from "./dialog-box";
import { Button, buttonVariants } from "./ui/button";

const { menu, discard, close: closeWord } = wording;

const boxes = {
  menu: { title: menu.title, text: undefined },
  how: menu.howThisWorks,
  discard: { title: discard.question, text: discard.warning },
};

/** Help, and a way out, on every screen. */
export function Menu() {
  const [open, setOpen] = useState(false);
  // Kept while the box fades out, so it does not turn empty.
  const [box, setBox] = useState<keyof typeof boxes>("menu");
  const close = () => setOpen(false);
  // The warning about an unused check takes its place, and then gives it back.
  const { warning, reading } = useCheck();
  // F7 S83.1, S83.3: a copy that was saved, or may have been, stays after a discard.
  const copy = reading?.bill.copy;
  const path = usePathname();

  // Next.js keeps a page that the family leaves. Its open box must not come along.
  useLayoutEffect(() => close, []);

  return (
    <>
      <Button
        size="touch"
        variant="ghost"
        aria-haspopup="dialog"
        onClick={() => {
          setBox("menu");
          setOpen(true);
        }}
      >
        {menu.title}
      </Button>
      <DialogBox open={open && !warning} onClose={close} {...boxes[box]}>
        {box === "discard" && copy?.state === "saved" && (
          <p>{savingWords.discard.saved}</p>
        )}
        {box === "discard" && copy?.state === "sent" && (
          <>
            <p>{savingWords.discard.unsure}</p>
            <DeletionCode code={copy.code} />
          </>
        )}
        {box === "menu" && (
          <>
            <Choice onClick={() => setBox("how")}>
              {menu.howThisWorks.title}
            </Choice>
            {process.env.SAVING === "on" && path !== "/delete" && (
              // Within the app, so that an open check stays as it is.
              <Link
                href="/delete"
                onClick={close}
                className={buttonVariants({
                  variant: "outline",
                  size: "touch",
                })}
              >
                {savingWords.delete.open}
              </Link>
            )}
            <Choice onClick={() => setBox("discard")}>{discard.action}</Choice>
          </>
        )}
        <Button size="touch" onClick={close}>
          {box === "discard" ? discard.keep : closeWord}
        </Button>
        {box === "discard" && (
          <Choice
            onClick={() => {
              close();
              void check.discard();
            }}
          >
            {discard.action}
          </Choice>
        )}
      </DialogBox>
    </>
  );
}

function Choice(props: { onClick: () => void; children: string }) {
  return <Button size="touch" variant="outline" {...props} />;
}
