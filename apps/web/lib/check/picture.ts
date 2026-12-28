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
): Promise<Bytes> {
  const address = URL.createObjectURL(picture);
  const image = new Image();
  const canvas = document.createElement("canvas");
  try {
    image.src = address;
    await image.decode().catch(() => {
      throw new CannotOpen();
    });
    const { naturalWidth: width, naturalHeight: height } = image;
    const scale = Math.min(1, maxHeight / height, maxWidth / width);
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new CannotOpen();
    // A JPEG has no see-through parts. Without this they turn black.
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const drawn = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", 0.85),
    );
    if (!drawn) throw new CannotOpen();
    return new Uint8Array(await drawn.arrayBuffer());
  } finally {
    // Phones have little room for opened pictures, and do not always give it back by themselves.
    image.removeAttribute("src");
    canvas.width = canvas.height = 0;
    URL.revokeObjectURL(address);
  }
}
