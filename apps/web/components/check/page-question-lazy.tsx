"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { Screen } from "@/components/screen";
import type { PageQuestion as Loaded } from "./page-question";

// Few bills have a question about their pages, and every page of the app would otherwise carry the screens for it.
// S34.4: at most 300 KB of JavaScript.
const load = () => import("./page-question");
const Question = dynamic(() => load().then((module) => module.PageQuestion), {
  loading: () => <Screen />,
});

/** Fetched while a bill is added, so that a question is there also if the signal is lost later. */
export const preloadPageQuestion = () => void load().catch(() => {});

export const PageQuestion = (props: ComponentProps<typeof Loaded>) => (
  <Question {...props} />
);
