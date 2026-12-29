import type { Ink } from "@bill-check/core";

// Makes the photo of a page easier to read: the right size, straight, evenly lit, and without table lines. Everything
// here works on a grey picture, in plain TypeScript. It changes light and place only, never what is printed.

export type Grey = { data: Uint8Array; width: number; height: number };

/** The size in which a page is read: its longest side, in pixels. */
export const workingSize = 2000;

/** From the red, green and blue of a canvas. What is transparent counts as paper. */
export function toGrey(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): Grey {
  const data = new Uint8Array(width * height);
  for (let i = 0, at = 0; i < data.length; i++, at += 4) {
    const light =
      0.299 * rgba[at]! + 0.587 * rgba[at + 1]! + 0.114 * rgba[at + 2]!;
    const seen = rgba[at + 3]! / 255;
    data[i] = light * seen + 255 * (1 - seen);
  }
  return { data, width, height };
}

/** The average of squares of pixels, which is enough to find a tilt. */
function smaller({ data, width, height }: Grey, by: number): Grey {
  const w = Math.floor(width / by);
  const h = Math.floor(height / by);
  const small = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let dy = 0; dy < by; dy++)
        for (let dx = 0; dx < by; dx++)
          sum += data[(y * by + dy) * width + x * by + dx]!;
      small[y * w + x] = sum / (by * by);
    }
  return { data: small, width: w, height: h };
}

/**
 * How much the page leans, as the rise for each pixel to the right: positive if the lines go down. It is the tilt that
 * packs the letters into the sharpest lines.
 */
export function findTilt(picture: Grey): number {
  const by = Math.max(
    1,
    Math.floor(Math.max(picture.width, picture.height) / 900),
  );
  const { data, width, height } = evenLight(smaller(picture, by), 7, 4);
  const dark: { x: number; y: number; ink: number }[] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const ink = 255 - data[y * width + x]!;
      if (ink > 80) dark.push({ x: x - width / 2, y, ink });
    }
  if (dark.length < 50) return 0;

  const extra = Math.ceil(width * 0.05);
  const sharpness = (tilt: number) => {
    const rows = new Float64Array(height + 2 * extra);
    for (const { x, y, ink } of dark) {
      const at = y - x * tilt + extra;
      const row = Math.floor(at);
      const part = at - row;
      if (row >= 0 && row + 1 < rows.length) {
        rows[row]! += ink * (1 - part);
        rows[row + 1]! += ink * part;
      }
    }
    let sum = 0;
    for (let i = 1; i < rows.length; i++) sum += (rows[i]! - rows[i - 1]!) ** 2;
    return sum;
  };
  let best = 0;
  let most = sharpness(0);
  // First roughly, then around the best, down to 0.001.
  for (const [from, to, step] of [
    [-80, 80, 5],
    [-4, 4, 1],
  ] as const) {
    const around = step === 1 ? Math.round(best * 1000) : 0;
    for (let n = from; n <= to; n += step) {
      const tilt = (around + n) / 1000;
      if (Math.abs(tilt) > 0.08) continue;
      const found = sharpness(tilt);
      if (found > most) [best, most] = [tilt, found];
    }
  }
  return best;
}

/** For each pixel, the largest value in a square around it. */
function largestAround(
  data: Uint8Array,
  width: number,
  height: number,
  reach: number,
) {
  const across = new Uint8Array(data.length);
  const all = new Uint8Array(data.length);
  // A list of candidates, largest first, so each pixel is looked at twice at most.
  const list = new Int32Array(Math.max(width, height));
  const slide = (
    from: Uint8Array,
    to: Uint8Array,
    start: number,
    step: number,
    count: number,
  ) => {
    let first = 0;
    let last = 0;
    for (let i = 0; i < count + reach; i++) {
      if (i < count) {
        const value = from[start + i * step]!;
        while (last > first && from[start + list[last - 1]! * step]! <= value)
          last--;
        list[last++] = i;
      }
      const at = i - reach;
      if (at < 0) continue;
      while (list[first]! < at - reach) first++;
      to[start + at * step] = from[start + list[first]! * step]!;
    }
  };
  for (let y = 0; y < height; y++) slide(data, across, y * width, 1, width);
  for (let x = 0; x < width; x++) slide(across, all, x, width, height);
  return all;
}

/** For each pixel, the average of a square around it. */
function average(
  data: Uint8Array,
  width: number,
  height: number,
  reach: number,
) {
  const across = new Float32Array(data.length);
  const all = new Uint8Array(data.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let x = -reach; x < width; x++) {
      if (x + reach < width) sum += data[row + x + reach]!;
      if (x < 0) continue;
      const count = Math.min(width - 1, x + reach) - Math.max(0, x - reach) + 1;
      across[row + x] = sum / count;
      if (x - reach >= 0) sum -= data[row + x - reach]!;
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -reach; y < height; y++) {
      if (y + reach < height) sum += across[(y + reach) * width + x]!;
      if (y < 0) continue;
      const count =
        Math.min(height - 1, y + reach) - Math.max(0, y - reach) + 1;
      all[y * width + x] = sum / count;
      if (y - reach >= 0) sum -= across[(y - reach) * width + x]!;
    }
  }
  return all;
}

/** Removes shadows: the paper around each pixel becomes white, and the print keeps its share of darkness. */
export function evenLight(
  { data, width, height }: Grey,
  brightest = 12,
  blur = 7,
): Grey {
  const paper = average(
    largestAround(data, width, height, brightest),
    width,
    height,
    blur,
  );
  const even = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++)
    even[i] = Math.min(255, (data[i]! / Math.max(1, paper[i]!)) * 255);
  return { data: even, width, height };
}

const isInk = 160;

/**
 * Whitens the lines of a table: dark runs that are up to 4 pixels thick and much longer than a letter. Where a letter
 * crosses a line, the pixels stay.
 */
export function eraseLines(
  { data, width, height }: Grey,
  textHeight: number,
): Grey {
  const clean = data.slice();
  const thick = 4;
  const erase = (
    lines: number,
    length: number,
    longest: number,
    at: (line: number, along: number) => number,
  ) => {
    for (let line = 0; line < lines; line++)
      for (let along = 0; along < length;) {
        let end = along;
        // A gap of one pixel does not end a line.
        while (
          end < length &&
          (data[at(line, end)]! < isInk ||
            (end + 1 < length && data[at(line, end + 1)]! < isInk))
        )
          end++;
        if (end - along > longest)
          for (let i = along; i < end; i++) {
            let before = 0;
            let after = 0;
            while (
              before <= thick &&
              line - before - 1 >= 0 &&
              data[at(line - before - 1, i)]! < isInk
            )
              before++;
            while (
              after <= thick &&
              line + after + 1 < lines &&
              data[at(line + after + 1, i)]! < isInk
            )
              after++;
            if (before + after + 1 <= thick) {
              clean[at(line, i)] = 255;
              // The soft edge of the line.
              for (const next of [line - before - 1, line + after + 1])
                if (next >= 0 && next < lines && data[at(next, i)]! < 235)
                  clean[at(next, i)] = 255;
            }
          }
        along = end + 1;
      }
  };
  erase(height, width, 0.03 * width, (y, x) => y * width + x);
  erase(width, height, 3 * textHeight, (x, y) => y * width + x);
  return { data: clean, width, height };
}

/**
 * Makes pale and soft print dark and sharp, for the reader that decides early what is ink. What lies beside the paper,
 * such as a dark table, becomes white, because it would shift that decision.
 */
export function strengthen({ data, width, height }: Grey): Grey {
  const soft = average(data, width, height, 2);
  const sharp = new Uint8Array(data.length);
  const count = new Uint32Array(256);
  for (let i = 0; i < data.length; i++) {
    const value = Math.max(0, Math.min(255, 2 * data[i]! - soft[i]!));
    sharp[i] = value;
    count[value]!++;
  }
  // The darkness that the darkest part of the page has. Print covers more than this.
  let dark = 0;
  for (let sum = count[0]!; dark < 128 && sum < 0.01 * data.length;)
    sum += count[++dark]!;
  const scale = 255 / (235 - dark);
  for (let i = 0; i < sharp.length; i++)
    sharp[i] = Math.max(0, Math.min(255, (sharp[i]! - dark) * scale));
  return { data: sharp, width, height };
}

/** Where there is ink, in 100 places across and 400 down. That is enough to see a row that nobody read. */
export function inkMap({ data, width, height }: Grey): Ink {
  const [across, down] = [100, 400];
  const dark = new Uint32Array(across * down);
  const all = new Uint32Array(across * down);
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y * down) / height) * across;
    for (let x = 0; x < width; x++) {
      const at = row + Math.floor((x * across) / width);
      all[at]!++;
      if (data[y * width + x]! < isInk) dark[at]!++;
    }
  }
  const bits = Array.from(dark, (count, i) =>
    count > 0.12 * all[i]! ? "1" : "0",
  );
  return { across, down, bits: bits.join("") };
}
