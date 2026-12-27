"use client";

import { wording } from "@bill-check/core";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";

export default function Failed() {
  const { heading, again } = wording.failed;
  return (
    <Notice heading={heading}>
      {/* A full page load, so nothing broken is kept in memory. */}
      <Button size="touch" onClick={() => location.replace("/")}>
        {again}
      </Button>
    </Notice>
  );
}
