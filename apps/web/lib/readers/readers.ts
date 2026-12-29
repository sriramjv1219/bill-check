import { isReplaced, Updated } from "../check/updated";
import { folder } from "./files";
import type { FromReader, Seen, ToReader } from "./messages";
import type { Pose } from "./picture-in-worker";

// Starts and stops the two photo readers. Only run-page.ts uses this.

export type ReaderName = "paddle" | "tesseract";

/** One reader in its own worker. A busy reader cannot be asked to stop, so stopping ends the worker. */
export type Reader = {
  read: (picture: Blob, pose?: Pose) => Promise<Seen>;
  stop: () => void;
};

const spawn = {
  paddle: () =>
    new Worker(new URL("./paddle.worker.ts", import.meta.url), {
      type: "module",
    }),
  tesseract: () =>
    new Worker(new URL("./tesseract.worker.ts", import.meta.url), {
      type: "module",
    }),
};

const needs: Record<ReaderName, string[]> = {
  paddle: ["ort.wasm", "find-text.onnx", "read-text.onnx", "letters.txt"],
  tesseract: [], // it asks for its own, by address
};

/** The reader did not start, crashed or was stopped. */
export class ReaderFailed extends Error {}

export function startReader(
  name: ReaderName,
  files: Record<string, ArrayBuffer>,
  /** Only the first reader can use several. */
  threads = 1,
): { reader: Reader; ready: Promise<void> } {
  const worker = spawn[name]();
  const send = (message: ToReader, move: Transferable[] = []) =>
    worker.postMessage(message, move);
  let job = 0;
  let waiting:
    | {
        resolve: (message: FromReader) => void;
        reject: (error: Error) => void;
      }
    | undefined;
  /** Why the worker is gone. It can go while nobody waits, and then the next question has to hear of it. */
  let gone: Error | undefined;
  const answer = () =>
    new Promise<FromReader>((resolve, reject) => {
      if (gone) return reject(gone);
      waiting = { resolve, reject };
    });
  let alive = false;
  const end = (error: Error) => {
    gone = error;
    worker.terminate();
    waiting?.reject(error);
    waiting = undefined;
  };
  const fail = () => end(new ReaderFailed());
  worker.onerror = async (event) => {
    event.preventDefault();
    if (alive) return fail();
    // Its own code did not load: there is a newer version, or this browser cannot run it.
    worker.terminate();
    end((await isReplaced()) ? new Updated() : new ReaderFailed());
  };
  worker.onmessage = ({ data }: MessageEvent<FromReader>) => {
    if (data.is === "alive") {
      alive = true;
      return;
    }
    if (data.is === "failed") return fail();
    // An answer to a question that nobody waits for any more.
    if (data.is === "read" && data.job !== job) return;
    waiting?.resolve(data);
    waiting = undefined;
  };
  const ready = answer().then(() => {});
  const own = Object.fromEntries(
    needs[name].map((file) => [file, files[file]!]),
  );
  send(
    {
      do: "start",
      files: own,
      folder: new URL(folder, location.origin).href,
      threads,
    },
    Object.values(own),
  );
  return {
    ready,
    reader: {
      stop: fail,
      async read(picture, pose) {
        const answered = answer();
        send({ do: "read", job: ++job, picture, pose });
        const message = await answered;
        if (message.is !== "read") throw new ReaderFailed();
        return message.seen;
      },
    },
  };
}
