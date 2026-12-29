// Pages of a made-up bill, drawn by the phone itself as large as a camera photo. No picture of a bill is in the
// repository, so there is none on the site either.

export type MadeUpLine = {
  name: string;
  quantity: number;
  ratePaise: number;
  amountPaise: number;
};

const perPage = 27;
const names = [
  "Private Ward Bed",
  "Nursing Charge per day",
  "Diet Charge per day",
  "Consultant Visit",
  "Physiotherapy Session",
  "Complete Blood Count",
  "Liver Function Test",
  "Serum Creatinine",
  "Chest X-ray",
  "Ultrasound Abdomen",
  "ECG",
  "Paracetamol 650mg Tab",
  "Pantoprazole 40mg Inj",
  "Ceftriaxone 1g Inj",
  "Ondansetron 4mg Inj",
  "Normal Saline 500ml",
  "Ringer Lactate 500ml",
  "Syringe 10 ml",
  "Surgical Gloves",
  "IV Cannula 20G",
  "IV Infusion Set",
  "Gauze Swab Pack",
  "Micropore Tape 1in",
  "Urine Bag",
];

/** The lines of one page. The same number always gives the same lines. */
export const linesOf = (page: number): MadeUpLine[] =>
  Array.from({ length: perPage }, (_, i) => {
    const n = (page - 1) * perPage + i;
    const quantity = 1 + ((n * 7) % 9);
    const ratePaise = 1250 + ((n * 7919) % 48_000) * 5;
    return {
      name: names[(n * 7) % names.length]!,
      quantity,
      ratePaise,
      amountPaise: quantity * ratePaise,
    };
  });

/** 1,23,456.50 */
export const money = (paise: number) =>
  (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });

/** 12 million pixels, as an ordinary phone camera makes them. */
const width = 3000;
const height = 4000;

/** Draws a page as if it lay on a table: a little turned, unevenly lit, and with the noise of a camera. */
export async function drawPage(page: number): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#6d6259";
  pen.fillRect(0, 0, width, height);
  pen.translate(width / 2, height / 2);
  pen.rotate(((page % 5) - 2) * 0.005);
  pen.translate(-width / 2, -height / 2);
  pen.fillStyle = "#f6f3ec";
  pen.fillRect(130, 110, width - 260, height - 220);

  const text = (words: string, x: number, y: number, end = false) => {
    pen.textAlign = end ? "right" : "left";
    pen.fillText(words, x, y);
  };
  pen.fillStyle = "#22242a";
  pen.font = "bold 74px sans-serif";
  text("Made-up Test Hospital", 260, 300);
  pen.font = "46px sans-serif";
  text("Admitted: 02-10-2026", 260, 400);
  text("Discharged: 12-10-2026", 1200, 400);
  text(`Page ${page}`, 2740, 400, true);
  pen.font = "bold 46px sans-serif";
  const top = 540;
  text("#", 260, top);
  text("Date", 370, top);
  text("Particulars", 700, top);
  text("Qty", 1880, top, true);
  text("Rate", 2300, top, true);
  text("Amount", 2740, top, true);
  pen.fillRect(240, top + 24, 2520, 4);
  pen.font = "46px sans-serif";
  for (const [i, line] of linesOf(page).entries()) {
    const y = top + 110 + i * 112;
    text(String((page - 1) * perPage + i + 1), 260, y);
    text(`${String(2 + (i % 10)).padStart(2, "0")}-10-26`, 370, y);
    text(line.name, 700, y);
    text(String(line.quantity), 1880, y, true);
    text(money(line.ratePaise), 2300, y, true);
    text(money(line.amountPaise), 2740, y, true);
  }

  pen.setTransform(1, 0, 0, 1, 0, 0);
  const light = pen.createLinearGradient(0, 0, width, height);
  light.addColorStop(0, "rgba(255,255,255,0.10)");
  light.addColorStop(1, "rgba(40,30,20,0.22)");
  pen.fillStyle = light;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = pen.createPattern(grain(), "repeat")!;
  pen.fillRect(0, 0, width, height);

  const picture = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/jpeg", 0.92),
  );
  // Phones have little room for opened pictures.
  canvas.width = canvas.height = 0;
  if (!picture) throw new Error("This phone could not draw the page.");
  return new File([picture], `made-up-${page}.jpg`, { type: "image/jpeg" });
}

/** A small tile of noise. Without it, the file is much smaller than a real photo. */
function grain() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 256;
  const pen = tile.getContext("2d")!;
  const image = pen.createImageData(256, 256);
  let seed = 7310;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 48_271) % 2_147_483_647;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = seed % 256;
    image.data[i + 3] = 16;
  }
  pen.putImageData(image, 0, 0);
  return tile;
}
