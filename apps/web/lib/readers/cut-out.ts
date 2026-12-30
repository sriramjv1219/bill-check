import type { Pose } from "./picture-in-worker";
import { CannotOpen } from "../check/picture";
import type { Bytes } from "../check/vault";

// Draws a part of a page from the photo as it was taken, at its full size, so that small print is as sharp as it can
// be. It is turned and straightened like the page that the readers got, but no light is evened and no line erased.

/** Wider than this, a picture shows no more of a bill, and needs memory that a cheap phone does not have. */
const mostWide = 3000;
/** White paper between two strips, so that they do not look like one. */
const between = 0.004;

type Part = { top: number; bottom: number };

/**
 * Where everything goes. The page is turned around its middle, as in picture-in-worker.ts, and a strip of it is moved to
 * its place in the new picture. The places are in % of the height of the upright page.
 */
export function layOutParts(
  width: number,
  height: number,
  { turn, tilt }: Pose,
  parts: Part[],
  most = mostWide,
) {
  const sideways = turn % 180 !== 0;
  const [wide, high] = sideways ? [height, width] : [width, height];
  const scale = Math.min(1, most / wide);
  const gap = Math.round(between * high * scale);
  let down = 0;
  const strips = parts.map(({ top, bottom }) => {
    const from = (top / 100) * high * scale;
    const tall = Math.max(1, Math.round(((bottom - top) / 100) * high * scale));
    const strip = { from, to: down, tall };
    down += tall + gap;
    return strip;
  });
  return {
    width: Math.max(1, Math.round(wide * scale)),
    height: Math.max(1, down - gap),
    scale,
    angle: (turn * Math.PI) / 180 - Math.atan(tilt),
    /** The middle of the upright page, in the size in which it is drawn. */
    middle: { x: (wide * scale) / 2, y: (high * scale) / 2 },
    strips,
  };
}

/** Whether there is anything on it. Looking needs memory too, so without enough of it a smaller picture is tried. */
function hasDrawn(
  context: CanvasRenderingContext2D,
  { width, height }: { width: number; height: number },
) {
  try {
    const { data } = context.getImageData(0, 0, width, height);
    return data.some((value) => value);
  } catch {
    return false;
  }
}

/** The strips of a page below each other, as a JPEG with nothing hidden in it. */
export async function cutOut(
  picture: Blob,
  pose: Pose | null,
  parts: Part[],
  most?: number,
): Promise<Bytes> {
  const address = URL.createObjectURL(picture);
  const image = new Image();
  const canvas = document.createElement("canvas");
  try {
    await new Promise((done, failed) => {
      image.onload = done;
      image.onerror = () => failed(new CannotOpen());
      image.src = address;
    });
    const { naturalWidth, naturalHeight } = image;
    const plan = layOutParts(
      naturalWidth,
      naturalHeight,
      pose ?? { turn: 0, tilt: 0 },
      parts,
      most,
    );
    canvas.width = plan.width;
    canvas.height = plan.height;
    const context = canvas.getContext("2d");
    if (!context) throw new CannotOpen();
    context.imageSmoothingQuality = "high";
    for (const { from, to, tall } of plan.strips) {
      context.save();
      context.beginPath();
      context.rect(0, to, plan.width, tall);
      context.clip();
      context.translate(plan.middle.x, plan.middle.y + to - from);
      context.rotate(plan.angle);
      context.scale(plan.scale, plan.scale);
      context.drawImage(image, -naturalWidth / 2, -naturalHeight / 2);
      context.restore();
    }
    // A phone that is short of memory, or a damaged photo: the browser draws nothing without saying so.
    if (!hasDrawn(context, plan)) throw new CannotOpen();
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "white";
    context.fillRect(0, 0, plan.width, plan.height);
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
