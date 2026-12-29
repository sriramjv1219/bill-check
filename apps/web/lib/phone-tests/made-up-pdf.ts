import { drawPage, linesOf, money } from "./made-up-photo";

// The pages of the made-up bill as a PDF: with text, as billing software makes it, or as pictures, as a scanner does.

type Part = string | Uint8Array<ArrayBuffer>;

/** How wide the figures are in Helvetica, for each point of its size. */
const widthOf = (figure: string) =>
  [...figure].reduce((sum, sign) => sum + (/\d/.test(sign) ? 556 : 278), 0) /
  1000;

/** What is written on a page of A4, which is 595 by 842 points. */
function textPage(page: number, first: number): Part[] {
  const size = 9;
  const say = (words: string, x: number, y: number, end = false) =>
    `BT /F1 ${size} Tf ${(end ? x - widthOf(words) * size : x).toFixed(1)} ${y} Td (${words}) Tj ET`;
  const written = [
    say("Made-up Test Hospital", 40, 800),
    say("Admitted: 02-10-2026", 40, 780),
    say("Discharged: 12-10-2026", 240, 780),
    say(`Page ${page}`, 500, 780),
    ...["#", "Date", "Particulars", "Qty", "Rate", "Amount"].map((words, i) =>
      say(words, [40, 65, 140, 345, 420, 515][i]!, 750),
    ),
    ...linesOf(page).flatMap((line, i) => {
      const y = 730 - i * 22;
      return [
        say(String(first + i), 40, y),
        say(`${String(2 + (i % 10)).padStart(2, "0")}-10-26`, 65, y),
        say(line.name, 140, y),
        say(String(line.quantity), 360, y, true),
        say(money(line.ratePaise), 440, y, true),
        say(money(line.amountPaise), 550, y, true),
      ];
    }),
  ].join("\n");
  return [`<</Length ${written.length}>>\nstream\n${written}\nendstream`];
}

export async function makePdf(
  pages: number,
  kind: "text" | "scan",
): Promise<File> {
  const objects: Part[][] = [
    ["<</Type/Catalog/Pages 2 0 R>>"],
    [], // the list of pages, once it is known
    ["<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"],
  ];
  /** Adds an object and gives its number. */
  const add = (...parts: Part[]) => objects.push(parts);
  const kids: number[] = [];
  let first = 1;
  for (let page = 1; page <= pages; page++) {
    let uses = "/Font<</F1 3 0 R>>";
    let content: number;
    if (kind === "text") content = add(...textPage(page, first));
    else {
      const picture = new Uint8Array(
        await (await drawPage(page)).arrayBuffer(),
      );
      const image = add(
        `<</Type/XObject/Subtype/Image/Width 3000/Height 4000/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${picture.length}>>\nstream\n`,
        picture,
        "\nendstream",
      );
      uses = `/XObject<</I1 ${image} 0 R>>`;
      const draw = "q 595 0 0 793 0 24 cm /I1 Do Q";
      content = add(`<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
    }
    first += linesOf(page).length;
    kids.push(
      add(
        `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<<${uses}>>/Contents ${content} 0 R>>`,
      ),
    );
  }
  objects[1] = [
    `<</Type/Pages/Kids[${kids.map((kid) => `${kid} 0 R`).join(" ")}]/Count ${pages}>>`,
  ];

  const file: Part[] = [];
  let length = 0;
  const write = (...parts: Part[]) => {
    file.push(...parts);
    // Only plain letters are written, so each is one byte.
    for (const part of parts) length += part.length;
  };
  write("%PDF-1.7\n");
  const places = objects.map((parts, i) => {
    const at = length;
    write(`${i + 1} 0 obj\n`, ...parts, "\nendobj\n");
    return `${String(at).padStart(10, "0")} 00000 n \n`;
  });
  const table = length;
  write(
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`,
    ...places,
    `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF\n`,
  );
  return new File(file, `made-up-${kind}.pdf`, { type: "application/pdf" });
}
