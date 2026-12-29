// The first reader. This is the only file that uses the PaddleOCR package, so that it can be replaced.
import { looksRead } from "@bill-check/core";
import { env } from "onnxruntime-web";
import { PaddleOcrService } from "ppu-paddle-ocr/web";
import { answer, type Seen } from "./messages";
import { drawGrey, empty, tidy, type Pose } from "./picture-in-worker";
import type { Grey } from "./tidy-picture";

type Box = { x: number; y: number; width: number; height: number };

/** Threads that do not start say nothing. Then the reader fails, and is started again with one. */
const threadsStartWithin = 20_000;

answer(async (files, folder, threads) => {
  env.wasm.numThreads = threads;
  env.wasm.proxy = false;
  // Given as bytes, so it is asked from nobody. Our own address is only there so that the package sets none.
  env.wasm.wasmPaths = { wasm: "/readers/" };
  if (threads > 1) {
    // Each thread is a worker that starts from this file. It is ours, so the security policy allows it.
    env.wasm.wasmPaths.mjs = `${folder}ort-threads.mjs`;
    env.wasm.initTimeout = threadsStartWithin;
  }
  env.wasm.wasmBinary = files["ort.wasm"];
  const service = new PaddleOcrService({
    model: {
      detection: files["find-text.onnx"],
      recognition: files["read-text.onnx"],
      charactersDictionary: files["letters.txt"],
    },
    detection: { maxSideLength: 1280 },
    // One box at a time: joined boxes would glue two columns together.
    recognition: {
      strategy: "per-box",
      recBatchSize: 1,
      minimumConfidence: 0.3,
      charactersDictionary: [],
    },
    session: { executionProviders: ["wasm"] },
    processing: { engine: "canvas-native" },
  });
  await service.initialize();

  const read = async (page: Grey) => {
    const canvas = drawGrey(page);
    const { results } = await service.recognize(canvas, {
      flatten: true,
      noCache: true,
    });
    empty(canvas);
    return results;
  };

  /** Of the longest pieces of text, how many can be read if the page is turned by this much? */
  const readable = async (page: Grey, boxes: Box[], turn: Pose["turn"]) => {
    const canvas = drawGrey(page);
    const { width: w, height: h } = canvas;
    const sideways = turn % 180 !== 0;
    const target = new OffscreenCanvas(sideways ? h : w, sideways ? w : h);
    const brush = target.getContext("2d", { willReadFrequently: true })!;
    brush.translate(target.width / 2, target.height / 2);
    brush.rotate((turn * Math.PI) / 180);
    brush.drawImage(canvas, -w / 2, -h / 2);
    empty(canvas);
    const moved = boxes.map(({ x, y, width, height }) => {
      if (turn === 180)
        return { x: w - x - width, y: h - y - height, width, height };
      if (turn === 90)
        return { x: h - y - height, y: x, width: height, height: width };
      if (turn === 270)
        return { x: y, y: w - x - width, width: height, height: width };
      return { x, y, width, height };
    });
    const results = await service.recognizeBoxes(target, moved);
    empty(target);
    return results.reduce(
      (sum, { text, confidence }) =>
        sum + (looksRead(text) ? 1 : 0) + confidence / 2,
      0,
    );
  };

  return async (picture, known): Promise<Seen> => {
    let { page, pose } = await tidy(picture, known);
    let results = await read(page);
    // The package turns a tall box by itself, so text that lies on its side can still be read. The page has to be turned.
    const words = results.filter(({ text }) => text.length > 2);
    const lying =
      words.filter(({ box }) => box.height > 1.5 * box.width).length * 2 >
      words.length;
    if (
      !known &&
      (results.filter(({ text }) => looksRead(text)).length < 5 || lying)
    ) {
      const canvas = drawGrey(page);
      const { boxes } = await service.detect(canvas);
      empty(canvas);
      const longest = boxes
        .toSorted(
          (a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height),
        )
        .slice(0, 8);
      let most = 0;
      let best: Pose["turn"] = 0;
      for (const turn of lying ? ([90, 270] as const) : ([0, 180] as const)) {
        const found = longest.length ? await readable(page, longest, turn) : 0;
        if (found > most) [best, most] = [turn, found];
      }
      if (best) {
        ({ page, pose } = await tidy(picture, { turn: best }));
        results = await read(page);
      }
    }
    const { width, height } = page;
    return {
      pose,
      shape: width / height,
      words: results.map(({ text, confidence, box }) => ({
        text,
        left: (box.x / width) * 100,
        right: ((box.x + box.width) / width) * 100,
        top: (box.y / height) * 100,
        bottom: ((box.y + box.height) / height) * 100,
        score: confidence,
      })),
    };
  };
});
