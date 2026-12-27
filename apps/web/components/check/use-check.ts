"use client";

import { useSyncExternalStore } from "react";
import { check } from "@/lib/check/browser";
import { opening } from "@/lib/check/check";

export { check };

export const useCheck = () =>
  useSyncExternalStore(check.subscribe, check.getState, () => opening);
