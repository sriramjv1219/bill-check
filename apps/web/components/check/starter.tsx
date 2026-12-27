"use client";

import { useEffect } from "react";
import { startCheck } from "@/lib/check/browser";

/** Brings back an unfinished check when any page opens. Shows nothing. */
export function Starter() {
  useEffect(startCheck, []);
  return null;
}
