import type { PageRecord } from "@bill-check/core";
import type { PdfText } from "./pdf-text";
import type { Reader, ReaderName } from "./readers";
import type { Bytes } from "../check/vault";

// What reading needs from the phone. Tests use a made-up one, see made-up-phone.ts.

/** A PDF that is open. Its pages are counted from 1. */
export type OpenPdf = {
  text: (page: number) => Promise<PdfText>;
  /** The page as a picture. */
  draw: (page: number) => Promise<Blob>;
  close: () => void;
};

export type Tools = Record<string, ArrayBuffer>;

/** A part of a page, from the top, as shares of its height. */
export type Part = { from: number; to: number };

/** "parts" are the heights that a cut-out shows, in % of the page. */
export type SentPage = {
  file: number;
  at: number;
  half?: 1 | 2;
  parts?: { top: number; bottom: number }[];
};

export type Phone = {
  now: () => number;
  wait: (milliseconds: number) => Promise<unknown>;
  /** What this phone lacks for reading photos, or null. */
  lacks: () => "no_wasm" | "low_memory" | null;
  /** Why nothing large should be downloaded without asking, or null. */
  saves: () => "data_saver" | "slow_network" | null;
  haveTools: () => Promise<boolean>;
  getTools: (
    progress: (share: number) => void,
    signal: AbortSignal,
    /** The family agreed to wait and to use their data. */
    agreed: boolean,
  ) => Promise<Tools>;
  /** How many threads the first reader may use. 1 where the browser does not allow more. */
  threads: () => number;
  startReader: (
    name: ReaderName,
    tools: Tools,
    threads: number,
  ) => { reader: Reader; ready: Promise<void> };
  openPdf: (
    pdf: Bytes,
    password: string | null,
    signal: AbortSignal,
  ) => Promise<OpenPdf>;
  /** Makes a picture ready to be sent: a JPEG of this height at most, without anything hidden in it. */
  toSend: (picture: Blob, height: number, part: Part) => Promise<Bytes>;
  /** The same for some strips of a page, from the photo at its full size. The page is turned and straightened first. */
  cutOut: (
    picture: Blob,
    pose: PageRecord["pose"],
    parts: { top: number; bottom: number }[],
    width: number,
  ) => Promise<Bytes>;
  /** Asks that the screen stays on. Returns what ends it. */
  keepScreenOn: () => () => void;
  isOnline: () => boolean;
  /** Sends JSON to one of our own routes. */
  send: (
    route: string,
    body: unknown,
    token: string | null,
    signal: AbortSignal,
    /** Which page it is about. This is not sent: only the test build uses it, to choose a made-up answer. */
    about?: SentPage,
  ) => Promise<Response>;
};
