import type { Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";

// Made-up files for the tests. They are made here each time, so the repository holds no picture and no PDF.

export type MadeUp = { name: string; mimeType: string; buffer: Buffer };

type Color = [red: number, green: number, blue: number];
export const red: Color = [200, 0, 0];
export const green: Color = [0, 140, 0];
export const blue: Color = [0, 0, 200];

/** The same file, longer. What comes after the end of a picture is left alone. */
export const padded = (file: MadeUp, bytes: number): MadeUp => ({
  ...file,
  buffer: Buffer.concat([file.buffer], bytes),
});

const part = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const all = Buffer.alloc(body.length + 8);
  all.writeUInt32BE(data.length);
  body.copy(all, 4);
  all.writeUInt32BE(crc32(body), body.length + 4);
  return all;
};

/** A picture of one colour, in the size asked for. A large one stays a small file. */
export function png(
  name: string,
  color: Color = red,
  width = 60,
  height = 80,
): MadeUp {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header.set([1, 3], 8); // one bit for each point, which says which of the colours it has
  const row = Buffer.alloc(1 + Math.ceil(width / 8));
  const rows = Buffer.concat(Array<Buffer>(height).fill(row));
  const buffer = Buffer.concat([
    Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
    part("IHDR", header),
    part("PLTE", Buffer.from(color)),
    part("IDAT", deflateSync(rows)),
    part("IEND", Buffer.alloc(0)),
  ]);
  return { name, mimeType: "image/png", buffer };
}

/** What a phone hides in a photo taken sideways: which way is up, the make of the phone and the location. */
function hidden() {
  const tiff = Buffer.alloc(140);
  let at = 0;
  const two = (...values: number[]) => {
    for (const value of values) at = tiff.writeUInt16BE(value, at);
  };
  const four = (...values: number[]) => {
    for (const value of values) at = tiff.writeUInt32BE(value, at);
  };
  two(0x4d4d, 42);
  four(8);
  two(3);
  two(0x010f, 2); // the make
  four(12, 110);
  two(0x0112, 3); // turn it to the right to see it upright
  four(1);
  two(6, 0);
  two(0x8825, 4); // where the location is
  four(1, 50);
  four(0);
  at = 50;
  two(2);
  two(1, 2); // north
  four(2, 0x4e000000);
  two(2, 5); // 19 degrees, 4 minutes, 33 seconds
  four(3, 80);
  four(0);
  at = 80;
  four(19, 1, 4, 1, 33, 1);
  tiff.write("MadeUpPhone\0", 110, "latin1");
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const start = Buffer.alloc(4);
  start.writeUInt16BE(0xffe1);
  start.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([start, body]);
}

/**
 * A photo taken sideways, with a location in it. As stored, it is wide, with red on the left and blue on the
 * right. The right way up, it is high, with red at the top.
 */
export async function sidewaysPhoto(
  page: Page,
  width = 80,
  height = 60,
): Promise<MadeUp> {
  const plain = await page.evaluate(
    async ([width, height]) => {
      const canvas = document.createElement("canvas");
      Object.assign(canvas, { width, height });
      const context = canvas.getContext("2d")!;
      context.fillStyle = "rgb(200, 0, 0)";
      context.fillRect(0, 0, width!, height!);
      context.fillStyle = "rgb(0, 0, 200)";
      context.fillRect(width! / 2, 0, width! / 2, height!);
      const blob = await new Promise<Blob | null>((done) =>
        canvas.toBlob(done, "image/jpeg"),
      );
      return [...new Uint8Array(await blob!.arrayBuffer())];
    },
    [width, height],
  );
  const buffer = Buffer.concat([
    Buffer.from(plain.slice(0, 2)),
    hidden(),
    Buffer.from(plain.slice(2)),
  ]);
  return { name: "sideways.jpg", mimeType: "image/jpeg", buffer };
}

/** The colour of a picture at two places, from 0 to 1 of its height, and its size. */
export const look = (image: HTMLImageElement) => {
  const canvas = document.createElement("canvas");
  const { naturalWidth: width, naturalHeight: height } = image;
  Object.assign(canvas, { width, height });
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0);
  const at = (part: number) => {
    const y = Math.floor(height * part);
    const [r, g, b] = context.getImageData(width >> 1, y, 1, 1).data;
    return r! > 120 ? "red" : g! > 90 ? "green" : b! > 120 ? "blue" : "other";
  };
  return { top: at(0.2), bottom: at(0.8), width, height };
};

/** A PDF with this number of pages. "more" is put in its catalogue, and "others" are further parts. */
export function pdf(
  name: string,
  pages = 1,
  {
    more = "",
    others = [] as string[],
    page = "",
    password = undefined as string | undefined,
  } = {},
): MadeUp {
  const first = 4 + others.length;
  const kids = Array.from({ length: pages }, (_, i) => `${first + i} 0 R`);
  const parts = [
    `<</Type/Catalog/Pages 2 0 R${more}>>`,
    `<</Type/Pages/Kids[${kids.join(" ")}]/Count ${pages}>>`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    ...others,
    ...kids.map(
      () =>
        `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>${page}>>`,
    ),
  ];
  let text = "%PDF-1.7\n";
  const places = parts.map((part, i) => {
    const at = text.length;
    text += `${i + 1} 0 obj\n${part}\nendobj\n`;
    return String(at).padStart(10, "0");
  });
  const table = text.length;
  text += `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n`;
  text += places.map((at) => `${at} 00000 n \n`).join("");
  const lock = password === undefined ? "" : protection(password);
  text += `trailer\n<</Size ${parts.length + 1}/Root 1 0 R${lock}>>\nstartxref\n${table}\n%%EOF\n`;
  return {
    name,
    mimeType: "application/pdf",
    buffer: Buffer.from(text, "latin1"),
  };
}

/**
 * The oldest protection of a PDF, which every reader knows. The made-up PDFs have no text, so nothing else has to be
 * locked.
 */
function protection(password: string) {
  const fill = Buffer.from(
    "28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a",
    "hex",
  );
  const full = Buffer.concat([Buffer.from(password, "latin1"), fill], 32);
  const id = Buffer.alloc(16, 7);
  const md5 = (...all: Buffer[]) =>
    createHash("md5").update(Buffer.concat(all)).digest().subarray(0, 5);
  const owner = rc4(md5(full), full);
  const allowed = Buffer.alloc(4);
  allowed.writeInt32LE(-4);
  const user = rc4(md5(full, owner, allowed, id), fill);
  const hex = (bytes: Buffer) => `<${bytes.toString("hex")}>`;
  return `/ID[${hex(id)}${hex(id)}]/Encrypt<</Filter/Standard/V 1/R 2/O${hex(owner)}/U${hex(user)}/P -4>>`;
}

function rc4(key: Buffer, data: Buffer) {
  const box = Array.from({ length: 256 }, (_, i) => i);
  const swap = (a: number, b: number) =>
    ([box[a], box[b]] = [box[b]!, box[a]!]);
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + box[i]! + key[i % key.length]!) & 255;
    swap(i, j);
  }
  let i = 0;
  let j = 0;
  const locked = data.map((byte) => {
    i = (i + 1) & 255;
    j = (j + box[i]!) & 255;
    swap(i, j);
    return byte ^ box[(box[i]! + box[j]!) & 255]!;
  });
  return Buffer.from(locked);
}
