// F6 S72: the PDF of a paper, made on the phone. The one renderer for all four. It is loaded only when needed.

import { jsPDF } from "jspdf";
import { type Block, type Paper, type PaperInput } from "@bill-check/core";
import { toSummary, type Fit } from "@bill-check/core/papers";
import { summaryFits } from "./fits";
import { charactersOf } from "./glyphs";

export type Fonts = { regular: Uint8Array; bold: Uint8Array };

const family = "NotoSans";
const margin = 48;
const normalSize = 11;

const binary = (bytes: Uint8Array) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};

export function createMaker(fonts: Fonts) {
  const known = charactersOf(fonts.regular);
  const encoded = {
    normal: binary(fonts.regular),
    bold: binary(fonts.bold),
  };
  // Q5: assumed. The font has the letters of Indian scripts, and the builder cannot join them, so a word of them would
  // print broken. Above U+FFFF the builder drops a character without a word.
  const needsJoining =
    /[\u0600-\u08ff\u0900-\u0dff\u0e00-\u0fff\u1000-\u109f\ua8e0-\ua8ff]/;
  const canDraw = (character: string) => {
    const code = character.codePointAt(0)!;
    if (/\s/.test(character)) return true;
    return code <= 0xffff && !needsJoining.test(character) && known.has(code);
  };

  /** Q5: assumed. What the font cannot draw is shown as "?", never left out without a word. */
  const drawable = (text: string) =>
    // The font has no tab.
    Array.from(text.normalize("NFC").replaceAll("\t", "    "), (one) =>
      canDraw(one) ? one : "?",
    ).join("");

  function render({ blocks }: Paper, size: number) {
    const doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
    for (const [style, data] of Object.entries(encoded)) {
      doc.addFileToVFS(`${style}.ttf`, data);
      doc.addFont(`${style}.ttf`, family, style);
    }
    const width = doc.internal.pageSize.getWidth() - 2 * margin;
    const bottom = doc.internal.pageSize.getHeight() - margin;
    const right = margin + width;
    let y = margin;

    const space = (height: number) => {
      if (y + height <= bottom) return;
      doc.addPage();
      y = margin;
    };

    type Style = { size?: number; bold?: boolean; soft?: boolean };
    const setStyle = ({ size: own = size, bold, soft }: Style) => {
      doc.setFont(family, bold ? "bold" : "normal");
      doc.setFontSize(own);
      doc.setTextColor(soft ? 90 : 0);
      return own * 1.35;
    };

    const wrap = (text: string, room: number): string[] =>
      drawable(text)
        .split("\n")
        .flatMap((line) => (line ? doc.splitTextToSize(line, room) : [""]));

    const write = (text: string, style: Style = {}, indent = 0) => {
      const height = setStyle(style);
      for (const line of wrap(text, width - indent)) {
        space(height);
        if (line) doc.text(line, margin + indent, y, { baseline: "top" });
        y += line ? height : height / 2;
      }
    };

    const row = ({ label, value, strong, note }: Block & { is: "row" }) => {
      const height = setStyle({ bold: strong });
      const shown = drawable(value);
      const room = width - doc.getTextWidth(shown) - 16;
      const lines = wrap(label, room);
      space(height * lines.length);
      doc.text(shown, right, y, { baseline: "top", align: "right" });
      for (const line of lines) {
        doc.text(line, margin, y, { baseline: "top" });
        y += height;
      }
      if (note) write(note, { soft: true, size: size - 1 });
    };

    const draw = (block: Block) => {
      switch (block.is) {
        case "title":
          write(block.text, { bold: true, size: size * 1.5 });
          break;
        case "heading":
          y += size * 0.3;
          // A heading never stands alone at the foot of a page.
          space(size * 5);
          write(block.text, { bold: true, size: size * 1.2 });
          break;
        case "text":
          write(block.text, { bold: block.strong, soft: block.soft });
          break;
        case "row":
          row(block);
          break;
        case "blank": {
          const height = setStyle({});
          space(height * 1.3);
          const label = drawable(`${block.label}:`);
          doc.text(label, margin, y, { baseline: "top" });
          doc.setDrawColor(90);
          doc.line(
            margin + doc.getTextWidth(label) + 6,
            y + size,
            margin + width * 0.75,
            y + size,
          );
          y += height * 1.3;
          break;
        }
        case "numbered":
          block.items.forEach(({ text, after }, i) => {
            const height = setStyle({});
            space(height * 2);
            doc.text(`${i + 1}.`, margin, y, { baseline: "top" });
            write(text, {}, 18);
            if (after) write(after, { bold: true }, 18);
            y += size * 0.4;
          });
          break;
        case "list":
          for (const item of block.items) {
            const height = setStyle({});
            space(height);
            doc.text("•", margin, y, { baseline: "top" });
            write(item, {}, 12);
          }
          break;
        case "rule":
          space(size);
          y += size * 0.4;
          doc.setDrawColor(160);
          doc.line(margin, y, right, y);
          y += size * 0.6;
      }
    };

    for (const block of blocks) {
      draw(block);
      y += size * 0.25;
    }
    return {
      pages: doc.getNumberOfPages(),
      bytes: () => new Uint8Array(doc.output("arraybuffer")),
    };
  }

  return {
    canDraw: (text: string) => Array.from(text.normalize("NFC")).every(canDraw),

    pdf: (paper: Paper): Uint8Array => render(paper, normalSize).bytes(),

    /** S68.3: always one page. */
    summary(input: PaperInput): Uint8Array {
      const tried: { fit: Fit; size: number }[] = summaryFits();
      for (const { fit, size } of tried) {
        const made = render(toSummary(input, fit), size);
        if (made.pages === 1) return made.bytes();
      }
      throw new Error("the summary does not fit one page.");
    },
  };
}

export type Maker = ReturnType<typeof createMaker>;
