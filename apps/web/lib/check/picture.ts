import type { Bytes } from "./vault";

// Pictures are opened by the browser and drawn again.

/** The browser cannot open this picture: it is damaged, or of a kind this phone does not know. */
export class CannotOpen extends Error {}

/**
 * Draws a picture again as a JPEG of at most this size, the way up that the phone recorded. Only what can be seen
 * is in the new one: not the location, the time or anything else that a phone hides in a photo.
 */
export async function redraw(
  picture: Blob,
  maxHeight: number,
  maxWidth = Infinity,
  /** Only this part of it, from the top, as shares of its height. */
  part = { from: 0, to: 1 },
): Promise<Bytes> {
  const address = URL.createObjectURL(picture);
  const image = new Image();
  const canvas = document.createElement("canvas");
  try {
    // Not decode(): that opens the picture at its full size first. For a photo of 50 million pixels, Chrome then
    // needed 4 times the memory.
    await new Promise((done, failed) => {
      image.onload = done;
      image.onerror = () => failed(new CannotOpen());
      image.src = address;
    });
    const { naturalWidth: width, naturalHeight: whole } = image;
    const top = whole * part.from;
    const height = whole * (part.to - part.from);
    const scale = Math.min(1, maxHeight / height, maxWidth / width);
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new CannotOpen();
    const { width: w, height: h } = canvas;
    context.drawImage(image, 0, top, width, height, 0, 0, w, h);
    // The start of a damaged picture can be fine, and then the browser draws nothing without saying so.
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    if (!data.some((value) => value)) throw new CannotOpen();
    // A JPEG has no see-through parts. Without white behind them they turn black.
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const drawn = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", 0.85),
    );
    if (!drawn) throw new CannotOpen();
    return new Uint8Array(await drawn.arrayBuffer());
  } finally {
    // Phones have little room for opened pictures, and do not always give it back by themselves.
    image.onload = image.onerror = null;
    image.removeAttribute("src");
    canvas.width = canvas.height = 0;
    URL.revokeObjectURL(address);
  }
}
