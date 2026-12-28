// The second reader. tesseract.js starts a worker of its own inside this one, so stopping this one stops both.
import { createWorker, OEM, PSM } from "tesseract.js";
import { answer, type Seen } from "./messages";
import { drawGrey, empty, tidy } from "./picture-in-worker";
import { eraseLines, inkMap, strengthen } from "./tidy-picture";

/** Small print is read better when it is larger. */
const larger = 1.5;

answer(async (_, folder) => {
  // It takes only addresses. The browser has these files already: download.ts checked them, and that they are still in
  // the browser's cache. An address that is left out would be somebody else's.
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: `${folder}tesseract-worker.js`,
    corePath: `${folder}tesseract-core.js`,
    langPath: folder,
    workerBlobURL: false,
    cacheMethod: "none",
  });
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    preserve_interword_spaces: "1",
  });

  return async (picture, known): Promise<Seen> => {
    const { page, pose } = await tidy(picture, known);
    const clean = eraseLines(page, page.height / 90);
    const canvas = drawGrey(strengthen(clean), larger);
    const { width, height } = canvas;
    const { data } = await worker.recognize(canvas, {}, { blocks: true });
    empty(canvas);
    const words = (data.blocks ?? [])
      .flatMap(({ paragraphs }) => paragraphs)
      .flatMap(({ lines }) => lines)
      .flatMap((line) => line.words);
    return {
      pose,
      shape: width / height,
      ink: inkMap(clean),
      words: words
        .filter(({ text }) => text.trim())
        .map(({ text, confidence, bbox }) => ({
          text,
          left: (bbox.x0 / width) * 100,
          right: (bbox.x1 / width) * 100,
          top: (bbox.y0 / height) * 100,
          bottom: (bbox.y1 / height) * 100,
          score: confidence / 100,
        })),
    };
  };
});
