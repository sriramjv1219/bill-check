"use client";

import { useLayoutEffect, useState } from "react";
import { wording } from "@bill-check/core";
import { check, useCheck } from "./check/use-check";
import { DialogBox } from "./dialog-box";
import { Button } from "./ui/button";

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
  const { warning } = useCheck();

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
        {box === "menu" && (
          <>
            <Choice onClick={() => setBox("how")}>
              {menu.howThisWorks.title}
            </Choice>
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
