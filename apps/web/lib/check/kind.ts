// What a file really is, and how large its picture is, from its first bytes. A name can say anything, and opening
// a picture that is too large can close the whole page on a phone.

/** The kinds of picture and PDF that a phone, scanner or app makes. */
export type Kind =
  | "application/pdf"
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif"
  | "image/bmp"
  | "image/heic"
  | "image/tiff";

const view = async (file: Blob, from: number, to: number) =>
  new DataView(await file.slice(from, to).arrayBuffer());

const letters = (bytes: DataView, from = 0, to = bytes.byteLength) =>
  new TextDecoder("latin1").decode(
    new Uint8Array(bytes.buffer).subarray(from, to),
  );

/** Returns null for anything that is not a picture or PDF. */
export async function kindOf(file: Blob): Promise<Kind | null> {
  const start = letters(await view(file, 0, 1024));
  if (start.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (/^[^]PNG\r\n\x1a\n/.test(start)) return "image/png";
  if (/^RIFF[^]{4}WEBP/.test(start)) return "image/webp";
  if (/^GIF8[79]a/.test(start)) return "image/gif";
  // "BM" could begin an ordinary text, so the length of the next part is looked at too.
  if (/^BM[^]{12}[\x0c\x28\x34\x38\x6c\x7c]\0\0\0/.test(start))
    return "image/bmp";
  if (/^[^]{4}ftyp(hei[cxms]|hev[cx]|mif1|msf1|avi[fs])/.test(start))
    return "image/heic";
  if (/^(II\*\0|MM\0\*)/.test(start)) return "image/tiff";
  // Some programs put something in front of a PDF, and readers allow that.
  if (start.includes("%PDF-")) return "application/pdf";
  return null;
}

/** The number of pixels in a picture, or null if it does not say. Nothing is opened. */
export async function pixels(file: Blob, kind: Kind): Promise<number | null> {
  try {
    if (kind === "image/jpeg") return await jpegPixels(file);
    if (kind === "image/heic") return await heicPixels(file);
    const start = await view(file, 0, 64);
    if (kind === "image/tiff") return await tiffPixels(file, start);
    if (kind === "image/png") return start.getUint32(16) * start.getUint32(20);
    if (kind === "image/gif")
      return start.getUint16(6, true) * start.getUint16(8, true);
    if (kind === "image/bmp") return bmpPixels(start);
    if (kind === "image/webp") return webpPixels(start);
  } catch (error) {
    // The file ends before it says so.
    if (!(error instanceof RangeError)) throw error;
  }
  return null;
}

/** Far more parts than a real photo has before its size. A file made of tiny ones would keep the phone busy. */
const mostParts = 2000;

/** A JPEG is a row of parts. One of them has the size, often after a part with a small picture in it. */
async function jpegPixels(file: Blob) {
  for (let at = 2, parts = 0; at < file.size && parts < mostParts; parts++) {
    const part = await view(file, at, at + 9);
    const type = part.getUint16(0);
    if (type === 0xffff) at += 1;
    else if (type === 0xffda || type < 0xff01) return null;
    else if (
      type >= 0xffc0 &&
      type <= 0xffcf &&
      ![4, 8, 12].includes(type & 15)
    )
      return part.getUint16(5) * part.getUint16(7);
    else at += 2 + part.getUint16(2);
  }
  return null;
}

/** A HEIC picture is often built from tiles, each with its own size. The largest size is the whole picture. */
async function heicPixels(file: Blob) {
  const start = await view(file, 0, 1_000_000);
  const text = letters(start);
  let most: number | null = null;
  for (
    let at = text.indexOf("ispe");
    at >= 0;
    at = text.indexOf("ispe", at + 1)
  )
    most = Math.max(
      most ?? 0,
      start.getUint32(at + 8) * start.getUint32(at + 12),
    );
  return most;
}

/**
 * A TIFF keeps its size in a list of notes, which can be anywhere in the file. A second list is another picture,
 * often another page. Only the first one would be drawn, so such a file is not opened.
 */
async function tiffPixels(file: Blob, start: DataView) {
  const little = start.getUint8(0) === 0x49; // "I"
  const at = start.getUint32(4, little);
  if (at < 8) return null;
  const count = (await view(file, at, at + 2)).getUint16(0, little);
  const notes = await view(file, at + 2, at + 2 + count * 12 + 4);
  if (notes.getUint32(count * 12, little) !== 0) return null;
  let width = 0;
  let height = 0;
  for (let note = 0; note < count * 12; note += 12) {
    const tag = notes.getUint16(note, little);
    if (tag !== 256 && tag !== 257) continue;
    // A short number (type 3) or a long one.
    const value =
      notes.getUint16(note + 2, little) === 3
        ? notes.getUint16(note + 8, little)
        : notes.getUint32(note + 8, little);
    if (tag === 256) width = value;
    else height = value;
  }
  return width * height || null;
}

function bmpPixels(start: DataView) {
  if (start.getUint32(14, true) === 12)
    return start.getUint16(18, true) * start.getUint16(20, true);
  // The height is below zero if the rows go from top to bottom.
  return Math.abs(start.getInt32(18, true) * start.getInt32(22, true));
}

function webpPixels(start: DataView) {
  const type = letters(start, 12, 16);
  if (type === "VP8 ")
    return (
      (start.getUint16(26, true) & 0x3fff) *
      (start.getUint16(28, true) & 0x3fff)
    );
  if (type === "VP8L") {
    const both = start.getUint32(21, true);
    return ((both & 0x3fff) + 1) * (((both >>> 14) & 0x3fff) + 1);
  }
  if (type !== "VP8X") return null;
  const three = (at: number) =>
    start.getUint16(at, true) + (start.getUint8(at + 2) << 16) + 1;
  return three(24) * three(27);
}
