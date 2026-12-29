import { describe, expect, test } from "vitest";
import {
  eraseLines,
  evenLight,
  findTilt,
  inkMap,
  strengthen,
  toGrey,
  type Grey,
} from "./tidy-picture";

// S22.1, on small made-up pictures. What the real readers make of tidied photos is in photos.test.ts.

const picture = (
  width: number,
  height: number,
  light: (x: number, y: number) => number,
): Grey => {
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) data[y * width + x] = light(x, y);
  return { data, width, height };
};
const at = ({ data, width }: Grey, x: number, y: number) =>
  data[y * width + x]!;

/** Lines of short dashes, like text, that lean by this much. */
const text = (tilt: number) =>
  picture(800, 1000, (x, y) => {
    const line = y - (x - 400) * tilt;
    return line > 100 && line < 900 && line % 40 < 12 && x % 14 < 9 ? 20 : 240;
  });

test("a colour picture becomes grey, and what is see-through counts as paper", () => {
  const { data } = toGrey(
    Uint8Array.from([255, 255, 255, 255, 255, 0, 0, 255, 0, 0, 0, 0]),
    3,
    1,
  );
  expect([...data]).toEqual([255, 76, 255]);
});

describe("S22.1 straighten", () => {
  test.each([-0.07, -0.02, 0, 0.013, 0.05])(
    "a page that leans by %f",
    (tilt) => {
      expect(findTilt(text(tilt))).toBeCloseTo(tilt, 2);
    },
  );

  test("an empty page is left as it is", () => {
    expect(findTilt(picture(800, 1000, () => 240))).toBe(0);
  });
});

test("S22.1 a shadow goes, and the print in it stays", () => {
  const shadow = (x: number) => 230 - x / 2;
  const even = evenLight(
    picture(300, 100, (x, y) =>
      y % 20 < 3 && x % 10 < 5 ? shadow(x) * 0.3 : shadow(x),
    ),
  );
  for (const x of [15, 155, 285]) {
    expect(at(even, x + 2, 50)).toBeGreaterThan(235);
    expect(at(even, x - 3, 42)).toBeLessThan(100);
  }
});

test("S22.1 the lines of a table go, and the letters stay, also where they touch a line", () => {
  const isLine = (x: number, y: number) => y === 50 || y === 51 || x === 120;
  const isLetter = (x: number, y: number) =>
    x >= 200 && x < 204 && y >= 38 && y < 58;
  const clean = eraseLines(
    picture(400, 200, (x, y) => (isLine(x, y) || isLetter(x, y) ? 0 : 255)),
    10,
  );
  expect(at(clean, 60, 50)).toBe(255);
  expect(at(clean, 60, 51)).toBe(255);
  expect(at(clean, 120, 150)).toBe(255);
  for (let y = 38; y < 58; y++) expect(at(clean, 201, y)).toBe(0);
});

test("pale print becomes dark, and paper stays white", () => {
  const strong = strengthen(
    picture(200, 100, (x, y) => (y % 20 < 4 && x % 10 < 6 ? 150 : 250)),
  );
  expect(at(strong, 2, 41)).toBeLessThan(80);
  expect(at(strong, 8, 50)).toBeGreaterThan(245);
});

test("the ink map shows where something is printed", () => {
  const { across, down, bits } = inkMap(
    picture(1000, 2000, (x, y) => (x < 30 && y >= 500 && y < 520 ? 0 : 255)),
  );
  expect([across, down, bits.length]).toEqual([100, 400, 40_000]);
  const ink = [...bits].flatMap((bit, i) => (bit === "1" ? [i] : []));
  expect(ink.map((i) => [i % 100, Math.floor(i / 100)])).toEqual(
    [100, 101, 102, 103].flatMap((y) => [0, 1, 2].map((x) => [x, y])),
  );
});
