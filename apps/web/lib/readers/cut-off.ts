import type { Bytes } from "../check/vault";

// A photo whose end is missing can still be opened, with a grey part where the rest of the page was. Such a page must
// never count as complete.

/** Whether the file ends before its picture does. Only known for JPEG and PNG, which is what phones make. */
export function isCutOff(bytes: Bytes, type: string): boolean {
  if (type === "image/jpeg") return !hasJpegEnd(bytes);
  if (type === "image/png") return !hasPngEnd(bytes);
  return false;
}

function hasJpegEnd(bytes: Bytes) {
  // The parts before the picture have their length. One of them can hold a small picture, with an end of its own.
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const type = bytes[at + 1]!;
    if (type === 0xff) {
      at++;
      continue;
    }
    at += 2 + (bytes[at + 2]! << 8) + bytes[at + 3]!;
    if (type === 0xda) break;
  }
  for (; at + 1 < bytes.length; at++)
    if (bytes[at] === 0xff && bytes[at + 1] === 0xd9) return true;
  return false;
}

function hasPngEnd(bytes: Bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 8; at + 12 <= bytes.length;) {
    const length = view.getUint32(at);
    // "IEND"
    if (view.getUint32(at + 4) === 0x49454e44) return true;
    at += 12 + length;
  }
  return false;
}
