import { expect, test } from "vitest";
import { layOutParts } from "./cut-out";

// S49.7: where the strips of a page go. That real photos are drawn so is tested in e2e/s49-cut-outs.tools.spec.ts.

/** Where a point of the photo comes to stand in the new picture, for this strip. */
function placed(
  plan: ReturnType<typeof layOutParts>,
  [width, height]: [number, number],
  [x, y]: [number, number],
  strip = 0,
) {
  const { angle, scale, middle, strips } = plan;
  const { from, to } = strips[strip]!;
  const [dx, dy] = [(x - width / 2) * scale, (y - height / 2) * scale];
  return [
    middle.x + dx * Math.cos(angle) - dy * Math.sin(angle),
    middle.y + to - from + dx * Math.sin(angle) + dy * Math.cos(angle),
  ].map((place) => Math.round(place) + 0);
}
const upright = { turn: 0 as const, tilt: 0 };

test("a straight page: the strips stand below each other, at full size", () => {
  const plan = layOutParts(1000, 2000, upright, [
    { top: 10, bottom: 11 },
    { top: 50, bottom: 60 },
  ]);
  expect(plan).toMatchObject({ width: 1000, height: 20 + 8 + 200, scale: 1 });
  expect(plan.strips).toEqual([
    { from: 200, to: 0, tall: 20 },
    { from: 1000, to: 28, tall: 200 },
  ]);
  expect(placed(plan, [1000, 2000], [100, 210])).toEqual([100, 10]);
  expect(placed(plan, [1000, 2000], [100, 1000], 1)).toEqual([100, 28]);
});

test.each([
  // The top left corner of the upright page, in the photo as it was taken.
  { turn: 90 as const, corner: [0, 1000] as [number, number] },
  { turn: 180 as const, corner: [2000, 1000] as [number, number] },
  { turn: 270 as const, corner: [2000, 0] as [number, number] },
])("a page turned by $turn stands upright", ({ turn, corner }) => {
  const plan = layOutParts(2000, 1000, { turn, tilt: 0 }, [
    { top: 0, bottom: 10 },
  ]);
  const isUpright = turn === 180;
  expect(plan.width).toBe(isUpright ? 2000 : 1000);
  expect(plan.height).toBe(isUpright ? 100 : 200);
  expect(placed(plan, [2000, 1000], corner)).toEqual([0, 0]);
});

test("a tilted line comes to lie level", () => {
  const tilt = 0.03;
  const plan = layOutParts(1000, 2000, { turn: 0, tilt }, [
    { top: 40, bottom: 60 },
  ]);
  const [, left] = placed(plan, [1000, 2000], [100, 1000 - 400 * tilt]);
  const [, right] = placed(plan, [1000, 2000], [900, 1000 + 400 * tilt]);
  expect(left).toBe(right);
});

test("a photo that is too wide is made smaller, and a strip is never empty", () => {
  const plan = layOutParts(6000, 8000, upright, [{ top: 5, bottom: 5 }], 3000);
  expect(plan).toMatchObject({ width: 3000, height: 1, scale: 0.5 });
  expect(plan.strips[0]).toEqual({ from: 200, to: 0, tall: 1 });
});
