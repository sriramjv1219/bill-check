import {
  evenLight,
  findTilt,
  toGrey,
  workingSize,
  type Grey,
} from "./tidy-picture";

// Opens a photo inside a worker and tidies it. Canvases are emptied as soon as they are used, to give memory back.

/** How the page lies in its photo. Known after the first reader, so that the second need not look for it again. */
export type Pose = { turn: 0 | 90 | 180 | 270; tilt: number };

const paper = "#fff";

function canvasOf(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const brush = canvas.getContext("2d", { willReadFrequently: true })!;
  brush.fillStyle = paper;
  brush.fillRect(0, 0, width, height);
  return { canvas, brush };
}

export const empty = (canvas: OffscreenCanvas) => {
  canvas.width = canvas.height = 0;
};

const greyOf = (canvas: OffscreenCanvas): Grey => {
  const { width, height } = canvas;
  const brush = canvas.getContext("2d", { willReadFrequently: true })!;
  return toGrey(brush.getImageData(0, 0, width, height).data, width, height);
};

/** Draws a grey picture on a canvas, larger if asked. */
export function drawGrey({ data, width, height }: Grey, scale = 1) {
  const { canvas, brush } = canvasOf(width, height);
  const image = new ImageData(width, height);
  for (let i = 0, at = 0; i < data.length; i++, at += 4) {
    image.data[at] = image.data[at + 1] = image.data[at + 2] = data[i]!;
    image.data[at + 3] = 255;
  }
  brush.putImageData(image, 0, 0);
  if (scale === 1) return canvas;
  const large = canvasOf(Math.round(width * scale), Math.round(height * scale));
  large.brush.imageSmoothingQuality = "high";
  large.brush.drawImage(canvas, 0, 0, large.canvas.width, large.canvas.height);
  empty(canvas);
  return large.canvas;
}

/** Opens a picture. If there is not enough memory for that, it is opened at half the size for reading. */
const openWhole = (picture: Blob) =>
  createImageBitmap(picture).catch(() =>
    createImageBitmap(picture, {
      resizeHeight: workingSize / 2,
      resizeQuality: "high",
    }),
  );

/** Opens a picture at the size for reading. */
async function open(picture: Blob) {
  const whole = await openWhole(picture);
  const scale = Math.min(1, workingSize / Math.max(whole.width, whole.height));
  const width = Math.round(whole.width * scale);
  const height = Math.round(whole.height * scale);
  const { canvas, brush } = canvasOf(width, height);
  brush.imageSmoothingQuality = "high";
  brush.drawImage(whole, 0, 0, width, height);
  whole.close();
  return canvas;
}

function turned(canvas: OffscreenCanvas, turn: Pose["turn"], tilt: number) {
  if (!turn && !tilt) return canvas;
  const sideways = turn % 180 !== 0;
  const target = canvasOf(
    sideways ? canvas.height : canvas.width,
    sideways ? canvas.width : canvas.height,
  );
  const { brush } = target;
  brush.imageSmoothingQuality = "high";
  brush.translate(target.canvas.width / 2, target.canvas.height / 2);
  brush.rotate((turn * Math.PI) / 180 - Math.atan(tilt));
  brush.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  empty(canvas);
  return target.canvas;
}

/** A page that is upright, straight and evenly lit. Without a pose, it is taken as upright and its tilt is looked for. */
export async function tidy(
  picture: Blob,
  pose: { turn: Pose["turn"]; tilt?: number } = { turn: 0 },
): Promise<{ page: Grey; pose: Pose }> {
  const upright = turned(await open(picture), pose.turn, 0);
  const tilt = pose.tilt ?? findTilt(greyOf(upright));
  const straight = turned(upright, 0, tilt);
  const page = evenLight(greyOf(straight));
  empty(straight);
  return { page, pose: { turn: pose.turn, tilt } };
}
