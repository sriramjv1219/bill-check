import type { TestId } from "./run";

// The phone tests of S35, in words for the one who does them.

export type Test = {
  name: string;
  criterion: string;
  time: string;
  steps: string[];
  /** How many pages the phone can draw for it. Without this, the test needs the camera. */
  pages?: number;
  /** The phone makes one PDF of these pages: with text, or as a scanner makes it. */
  pdf?: "text" | "scan";
  /** The 4 minutes for a bill do not count. */
  noLimit?: true;
  /** The reading tools arrive as slowly as on 3G. */
  slow?: true;
  /** The reading tools are downloaded once more, as on the first visit. */
  firstDownload?: true;
};

const add = (photos: string) =>
  `On "Add every page of the bill", choose ${photos}, or tap "Add made-up pages" in the bar at the top.`;
const addPdf =
  'On "Add every page of the bill", tap "Add made-up PDF" in the bar at the top, or choose a made-up PDF that is on the phone.';
const until =
  'Tap "Read my bill" and leave the phone alone until the result appears. Then tap "Finish" in the bar.';

export const tests: Record<TestId, Test> = {
  camera: {
    name: "Camera, 10 times",
    criterion: "S35.2",
    time: "about 5 minutes",
    steps: [
      'On "Add every page of the bill", tap "Take photos" and take one photo of any printed page. Do this 10 times, one photo each time.',
      "If the page loads again by itself, go on where it stands.",
      'When 10 photos are in the list, reload the page once. Then tap "Finish" in the bar.',
    ],
  },
  ten: {
    name: "10 pages",
    criterion: "S35.3",
    time: "up to 10 minutes",
    pages: 10,
    firstDownload: true,
    steps: [
      "Use mobile data (4G) if you can. It downloads about 20 MB.",
      add("your 10 photos in good light"),
      until,
    ],
  },
  twenty: {
    name: "20 pages",
    criterion: "S35.4",
    time: "up to 20 minutes",
    pages: 20,
    noLimit: true,
    steps: [
      "Unplug the phone, so that the battery can be measured.",
      add("all 20 photos"),
      until,
      "Notice whether the phone gets hot.",
    ],
  },
  away: {
    name: "Another app and a locked screen",
    criterion: "S35.5",
    time: "about 15 minutes",
    pages: 20,
    noLimit: true,
    steps: [
      add("all 20 photos"),
      'Tap "Read my bill" and wait until 2 pages are read.',
      "Lock the screen for a little more than 5 minutes, then unlock it. This counts only while pages are still being read.",
      "Open another app for a minute, then come back.",
      'When the result appears, tap "Finish" in the bar.',
    ],
  },
  slow: {
    name: "Slow connection",
    criterion: "S35.6",
    time: "about 4 minutes",
    pages: 2,
    slow: true,
    firstDownload: true,
    steps: [
      "Use Wi-Fi. The app slows the download to the speed of 3G by itself.",
      add("2 photos"),
      'Tap "Read my bill" at once, so that the download is seen.',
      'When the result appears, tap "Finish" in the bar.',
    ],
  },
  pdf: {
    name: "PDF bill",
    criterion: "No pass mark",
    time: "about 1 minute",
    pages: 10,
    pdf: "text",
    steps: [addPdf, until],
  },
  scan: {
    name: "Scanned PDF",
    criterion: "No pass mark",
    time: "about 3 minutes",
    pages: 3,
    pdf: "scan",
    steps: [
      "This is a PDF that holds only pictures, so its pages are read like photos.",
      addPdf,
      until,
    ],
  },
};
