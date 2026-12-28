import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { wording } from "@bill-check/core";
import { Consent } from "@/components/check/consent";
import { Declined } from "@/components/check/declined";
import { Ended } from "@/components/check/ended";
import { Moment } from "@/components/check/moment";
import Failed from "./error";
import GlobalError from "./global-error";
import RootLayout from "./layout";
import NotFound from "./not-found";
import Check from "./check/page";
import Start from "./page";

// The font is prepared by Next.js during the build.
vi.mock("next/font/google", () => ({ Geist: () => ({ variable: "font" }) }));

test("an unknown address leads back to Start", () => {
  const html = renderToStaticMarkup(<NotFound />);
  expect(html).toContain(wording.notFound.heading);
  expect(html).toContain('href="/"');
});

test("an unexpected error offers a way out", () => {
  const html = renderToStaticMarkup(<Failed />);
  expect(html).toContain(wording.failed.heading);
  expect(html).toContain(wording.failed.again);
  expect(html).toContain(wording.menu.title);
});

test("a failure of the whole site shows the same message", () => {
  const html = renderToStaticMarkup(<GlobalError />);
  expect(html).toContain('lang="en-IN"');
  expect(html).toContain(wording.failed.heading);
  expect(html).toContain(wording.failed.again);
});

test("every page is marked as Indian English", () => {
  const html = renderToStaticMarkup(
    <RootLayout params={Promise.resolve({})}>
      <Start />
    </RootLayout>,
  );
  expect(html).toContain('lang="en-IN"');
  expect(html).toContain("Bill Check");
});

test("S1.1 S1.2 Start says what the app does, and what it does not do", () => {
  const html = renderToStaticMarkup(<Start />).replaceAll("&#x27;", "'");
  const { heading, intro, points, limitsHeading, limits } = wording.start;
  for (const sentence of [heading, intro, ...points, limitsHeading, limits])
    expect(html).toContain(sentence);
});

test("the check shows only the app's name until its screen is known", () => {
  const html = renderToStaticMarkup(<Check />);
  expect(html).toContain("Bill Check");
  expect(html).not.toContain("<h1");
});

test("S2.1 S2.2 S2.3 Consent says everything, with nothing chosen or ticked", () => {
  const html = renderToStaticMarkup(<Consent />)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');
  const { handling, limits, relationships, agreement, guardian } =
    wording.consent;
  for (const sentence of [
    ...handling,
    limits,
    ...Object.values(relationships),
    agreement,
  ])
    expect(html).toContain(sentence);
  expect(html.indexOf(handling.at(-1)!)).toBeLessThan(html.indexOf(agreement));
  expect(html).not.toContain(guardian);
  expect(html).not.toContain('aria-checked="true"');
});

test("S3.3 Declined explains what the family can still do", () => {
  const html = renderToStaticMarkup(<Declined />);
  const { heading, stopped, ask } = wording.declined;
  for (const sentence of [heading, stopped, ask.before, ask.after])
    expect(html).toContain(sentence);
  expect(html).toContain('href="/"');
});

test("S4.1 S4.2 Moment offers three choices and says what they change", () => {
  const html = renderToStaticMarkup(<Moment />);
  const { heading, effect, choices } = wording.moment;
  for (const sentence of [heading, effect, ...Object.values(choices)])
    expect(html).toContain(sentence);
  expect(html).not.toContain('aria-pressed="true"');
});

test("S9.3 the end of a session gives the reason and a way on", () => {
  const html = renderToStaticMarkup(<Ended />);
  const { heading, idle, again } = wording.ended;
  for (const sentence of [heading, idle, again])
    expect(html).toContain(sentence);
});
