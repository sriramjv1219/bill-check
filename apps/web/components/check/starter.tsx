"use client";

import { useEffect } from "react";
import { check } from "./use-check";

/** Brings back an unfinished check when any page opens. Shows nothing. */
export function Starter() {
  useEffect(() => void check.start(), []);
  return null;
}
