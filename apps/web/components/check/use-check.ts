"use client";

import { useSyncExternalStore } from "react";
import { createCheck, opening } from "@/lib/check/check";

/** The check in this tab. */
export const check = createCheck();

export const useCheck = () =>
  useSyncExternalStore(check.subscribe, check.getState, () => opening);
