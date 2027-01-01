import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { say, wording } from "@bill-check/core";
import { opening, type State } from "@/lib/check/check";
import { madeUpFile } from "@/lib/check/memory";
import { CheckScreens } from "./screens";

let state: State = opening;
// Loaded later in the app (F6 S75.2). Here they are there at once.
vi.mock("./later", () => import("./later-screens"));
vi.mock("./use-check", () => ({ check: {}, useCheck: () => state }));

const { upload } = wording;
const show = (changes: Partial<State>) => {
  state = { ...opening, screen: "upload", ...changes };
  return renderToStaticMarkup(<CheckScreens />);
};

const photo = { ...madeUpFile("IMG_1.jpg"), small: new Uint8Array(1) };
const pdf = { ...madeUpFile("bill.pdf"), type: "application/pdf", pages: 3 };

test("S13.1 S13.2 S17.3 without pages, the screen offers every way to add one, the limits and the advice", () => {
  const html = show({});
  for (const sentence of [
    upload.takePhotos,
    upload.choosePhotos,
    upload.choosePdf,
    upload.limits,
    upload.tips.title,
    ...upload.tips.list,
    upload.whatsApp.title,
    upload.whatsApp.text,
    upload.none,
  ])
    expect(html).toContain(sentence);
  // Only "Take photos" opens the camera, and it takes one photo at a time.
  expect(
    html.match(/<input[^>]*>/g)!.map((tag) => /capture/.test(tag)),
  ).toEqual([true, false, false]);
  expect(html.match(/<input[^>]*multiple/g)).toHaveLength(2);
  expect(html).not.toContain(upload.remove);
});

test("S13.3 S14.1 S14.2 S17.1 pages are counted over photos and PDFs, in order", () => {
  const files = [photo, pdf, photo].map((file, place) => ({ ...file, place }));
  const text = show({ files }).replace(/<[^>]+>/g, "|");
  const parts = [
    say.pagesAdded(5),
    say.page(1),
    "bill.pdf",
    say.pages(3),
    say.page(5),
  ];
  const found = parts.map((part) => text.indexOf(`|${part}|`));
  expect(found).toEqual([...found].sort((a, b) => a - b));
  expect(found).not.toContain(-1);
  expect(text).not.toContain("IMG_1.jpg");
  expect(text).not.toContain(upload.none);
});

test("S14.1 one PDF alone is named as a PDF", () => {
  expect(show({ files: [{ ...pdf, place: 1 }] })).toContain(say.pdfAdded(3));
});

test("S13.4 while pages are added the family is told to wait, and no button works", () => {
  const html = show({ adding: true });
  expect(html).toContain(upload.adding);
  expect(html).not.toContain(upload.none);
  expect(html.match(/aria-disabled="true"/g)).toHaveLength(3);
});

test("S14.4 a file that could not be opened is named, with what to do instead", () => {
  const html = show({
    refused: [{ reason: "open", names: ["a.jpg", "b.pdf"] }],
  });
  expect(html).toContain("a.jpg, b.pdf");
  expect(html).toContain(upload.refused.open);
});

test("a problem with saving is said on the screen where it happened", () => {
  const problem = { field: "failed" } as const;
  expect(show({ problem })).toContain(wording.failed.heading);
  expect(show({ screen: "moment", problem })).toContain(wording.failed.heading);
});

test("S15.1 S15.7 each refusal is said once, with its files, except for the extra ones", () => {
  const html = show({
    refused: [
      { reason: "size", names: ["large.jpg"] },
      { reason: "files", names: ["21.jpg", "22.jpg"] },
    ],
  });
  expect(html).toContain("large.jpg");
  expect(html).toContain(upload.refused.size);
  expect(html).toContain(upload.refused.files);
  expect(html).not.toContain("21.jpg");
});

test("S16.1 the password is asked also after Back, on the screen the family went to", () => {
  const asking = { name: "bill.pdf", wrong: false, trying: false };
  expect(show({ screen: "moment", asking })).toContain(
    wording.password.heading,
  );
});

test("S17.8 after an update, one button reloads the page", () => {
  expect(show({})).not.toContain(wording.updated);
  expect(show({ updated: true })).toContain(wording.updated);
});

test("S16.1 S16.3 a protected PDF is named, with a field for its password", () => {
  const { heading, text, label, wrong } = wording.password;
  const asking = { name: "bill.pdf", wrong: false, trying: false };
  const html = show({ asking });
  for (const sentence of ["bill.pdf", heading, text, label])
    expect(html).toContain(sentence);
  expect(html).toContain('type="password"');
  expect(html).not.toContain(wrong);
  expect(show({ asking: { ...asking, wrong: true } })).toContain(wrong);
  expect(show({ asking: { ...asking, trying: true } })).toContain(
    upload.adding,
  );
});
