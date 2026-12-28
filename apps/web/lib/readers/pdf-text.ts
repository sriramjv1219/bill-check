import type { PageText, Word } from "@bill-check/core";
import type { PDFPageProxy } from "pdfjs-dist";

// Takes the text of a PDF page with its places, and says whether that text can be trusted.

type Matrix = readonly number[];

/** Does b first, then a. */
const times = (a: Matrix, b: Matrix) => [
  a[0]! * b[0]! + a[2]! * b[1]!,
  a[1]! * b[0]! + a[3]! * b[1]!,
  a[0]! * b[2]! + a[2]! * b[3]!,
  a[1]! * b[2]! + a[3]! * b[3]!,
  a[0]! * b[4]! + a[2]! * b[5]! + a[4]!,
  a[1]! * b[4]! + a[3]! * b[5]! + a[5]!,
];

export type PdfText = PageText & {
  /**
   * False for a scan: hidden text behind a picture is a scanner's guess and can have wrong digits, so the page is read
   * as a photo.
   */
  real: boolean;
  /** Text that lies across the page, such as a stamp, holds an amount. So the page is not complete without it. */
  slanted: boolean;
  /** A picture on the page is too large to open, so nobody can say what it shows. */
  tooLarge?: boolean;
};

type Ops = typeof import("pdfjs-dist").OPS;

/** Looks at what is drawn: how many characters are invisible, and how much of the page is a picture. */
async function drawing(page: PDFPageProxy, ops: Ops, area: number) {
  const { fnArray, argsArray } = await page.getOperatorList();
  let now: Matrix = [1, 0, 0, 1, 0, 0];
  let hidden = false;
  const before: { now: Matrix; hidden: boolean }[] = [];
  let letters = 0;
  let unseen = 0;
  let pictures = 0;
  for (const [i, op] of fnArray.entries()) {
    const args = argsArray[i];
    if (op === ops.save || op === ops.paintFormXObjectBegin)
      before.push({ now, hidden });
    if (op === ops.restore || op === ops.paintFormXObjectEnd)
      ({ now, hidden } = before.pop() ?? { now, hidden });
    if (op === ops.transform) now = times(now, args);
    if (op === ops.paintFormXObjectBegin && args[0]) now = times(now, args[0]);
    // 3 is invisible, and 7 only cuts out a shape.
    if (op === ops.setTextRenderingMode)
      hidden = args[0] === 3 || args[0] === 7;
    if (op === ops.showText) {
      const count = (args[0] as unknown[]).filter(
        (glyph) => typeof glyph === "object" && glyph,
      ).length;
      letters += count;
      if (hidden) unseen += count;
    }
    if (
      op === ops.paintImageXObject ||
      op === ops.paintInlineImageXObject ||
      op === ops.paintImageMaskXObject
    )
      // A picture fills a square of 1 by 1, stretched by what came before. Some scanners cut a page into strips.
      pictures += Math.abs(now[0]! * now[3]! - now[1]! * now[2]!);
  }
  return {
    invisible: letters ? unseen / letters : 0,
    picture: pictures / area,
  };
}

export async function readPdfText(
  page: PDFPageProxy,
  ops: Ops,
): Promise<PdfText> {
  // The view turns the page upright, as its own rotation says.
  const view = page.getViewport({ scale: 1 });
  const { items, styles } = await page.getTextContent();
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = page.view;
  const { invisible, picture } = await drawing(
    page,
    ops,
    Math.abs((x1 - x0) * (y1 - y0)) || 1,
  );

  const pieces = items.flatMap((item) => {
    if (!("str" in item) || !item.str.trim()) return [];
    const at = times(view.transform, item.transform as number[]);
    const angle = (Math.atan2(at[1]!, at[0]!) * 180) / Math.PI;
    return { item, at, angle, size: Math.hypot(at[2]!, at[3]!) };
  });
  // A table can be printed sideways on an upright page. The way most of the letters lie is upright.
  const turns = [0, 90, 180, 270].map((turn) => ({
    turn,
    letters: pieces
      .filter(({ angle }) => apart(angle, turn) < 5)
      .reduce((sum, { item }) => sum + item.str.length, 0),
  }));
  const { turn } = turns.sort((a, b) => b.letters - a.letters)[0]!;
  const sideways = turn % 180 !== 0;
  const width = sideways ? view.height : view.width;
  const height = sideways ? view.width : view.height;

  const words: Word[] = [];
  let slanted = false;
  for (const { item, at, angle, size } of pieces) {
    if (apart(angle, turn) >= 5) {
      if (/\d\.\d{2}\b/.test(item.str)) slanted = true;
      continue;
    }
    const [x, y] = upright(at[4]!, at[5]!, turn, view.width, view.height);
    const { ascent = 0.75, descent = -0.25 } = styles[item.fontName] ?? {};
    const font = fontOf(page, item.fontName);
    words.push({
      text: item.str,
      left: (x / width) * 100,
      right: ((x + item.width * (view.scale ?? 1)) / width) * 100,
      top: ((y - (ascent || 0.75) * size) / height) * 100,
      bottom: ((y - (descent || -0.25) * size) / height) * 100,
      score: null,
      bold: font.bold,
    });
  }

  const text = words.map((word) => word.text).join("");
  const letters = text.replace(/\s/g, "");
  const unreadable = letters.replace(
    /[^\p{Co}\p{Cn}\p{Cc}\uFFFD]/gu,
    "",
  ).length;
  return {
    words,
    shape: width / height,
    slanted,
    real:
      invisible <= 0.05 &&
      picture <= 0.5 &&
      letters.length >= 50 &&
      unreadable <= 0.05 * letters.length,
  };
}

/** How many degrees two directions differ. */
const apart = (a: number, b: number) =>
  Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** Where a point is after the page is turned back by this much. */
function upright(x: number, y: number, turn: number, w: number, h: number) {
  if (turn === 90) return [y, w - x] as const;
  if (turn === 180) return [w - x, h - y] as const;
  if (turn === 270) return [h - y, x] as const;
  return [x, y] as const;
}

function fontOf(page: PDFPageProxy, name: string): { bold: boolean } {
  try {
    const font = page.commonObjs.get(name);
    return { bold: !!font?.bold || /bold|black|heavy/i.test(font?.name ?? "") };
  } catch {
    return { bold: false }; // the font was not needed for drawing
  }
}
