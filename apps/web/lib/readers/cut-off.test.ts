import { expect, test } from "vitest";
import { isCutOff } from "./cut-off";

const small = [0xff, 0xe1, 0, 6, 0xff, 0xd8, 0xff, 0xd9]; // a small picture of its own, with an end
const picture = [0xff, 0xda, 0, 4, 1, 2, 50, 60, 70, 80];
const jpeg = (...parts: number[][]) =>
  new Uint8Array([0xff, 0xd8, ...parts.flat()]);

test("S25.4 a JPEG that ends too early is noticed, also with a small picture inside", () => {
  expect(isCutOff(jpeg(small, picture, [0xff, 0xd9]), "image/jpeg")).toBe(
    false,
  );
  expect(
    isCutOff(jpeg(small, [0xff], picture, [0xff, 0xd9, 0, 0]), "image/jpeg"),
  ).toBe(false);
  expect(isCutOff(jpeg(small, picture), "image/jpeg")).toBe(true);
  expect(isCutOff(jpeg(small), "image/jpeg")).toBe(true);
});

test("S25.4 a PNG that ends too early is noticed", () => {
  const part = (type: string, length: number) => [
    ...[0, 0, 0, length],
    ...new TextEncoder().encode(type),
    ...Array<number>(length + 4).fill(7),
  ];
  const start = Array<number>(8).fill(1);
  const png = (...parts: number[][]) =>
    new Uint8Array([...start, ...parts.flat()]);
  expect(isCutOff(png(part("IDAT", 20), part("IEND", 0)), "image/png")).toBe(
    false,
  );
  expect(isCutOff(png(part("IDAT", 20)), "image/png")).toBe(true);
});

test("of other kinds nobody can tell", () => {
  expect(isCutOff(new Uint8Array(3), "image/webp")).toBe(false);
});
