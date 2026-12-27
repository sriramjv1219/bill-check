import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { wording } from "@bill-check/core";
import Failed from "./error";
import GlobalError from "./global-error";
import RootLayout from "./layout";
import NotFound from "./not-found";
import Home from "./page";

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
});

test("a failure of the whole site shows the same message", () => {
  const html = renderToStaticMarkup(<GlobalError />);
  expect(html).toContain('lang="en-IN"');
  expect(html).toContain(wording.failed.heading);
});

test("every page is marked as Indian English", () => {
  const html = renderToStaticMarkup(
    <RootLayout params={Promise.resolve({})}>
      <Home />
    </RootLayout>,
  );
  expect(html).toContain('lang="en-IN"');
  expect(html).toContain("Bill Check");
});
