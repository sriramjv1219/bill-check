import type { Ink, PageText } from "@bill-check/core";
import type { Pose } from "./picture-in-worker";

// What the page and a reader worker say to each other. A worker gets its own tool files and one picture. It never gets
// the key, the token or the locked storage.

/** What a reader found on one page. */
export type Seen = PageText & {
  pose: Pose;
  /** From the second reader only. */
  ink?: Ink;
};

export type ToReader =
  | {
      do: "start";
      files: Record<string, ArrayBuffer>;
      folder: string;
      threads: number;
    }
  | { do: "read"; job: number; picture: Blob; pose?: Pose };

export type FromReader =
  | { is: "alive" }
  | { is: "ready" }
  | { is: "failed"; job: number | null }
  | { is: "read"; job: number; seen: Seen };

/** Runs one worker's side: an error in it is told as "failed", without its text, which could hold words of the bill. */
export function answer(
  start: (
    files: Record<string, ArrayBuffer>,
    folder: string,
    threads: number,
  ) => Promise<(picture: Blob, pose?: Pose) => Promise<Seen>>,
) {
  let read: Awaited<ReturnType<typeof start>> | undefined;
  const say = (message: FromReader) => self.postMessage(message);
  self.onmessage = async ({ data }: MessageEvent<ToReader>) => {
    const job = data.do === "read" ? data.job : null;
    try {
      if (data.do === "start") {
        read = await start(data.files, data.folder, data.threads);
        say({ is: "ready" });
      } else if (read)
        say({
          is: "read",
          job: data.job,
          seen: await read(data.picture, data.pose),
        });
      else throw new Error();
    } catch (error) {
      if (process.env.TEST_TOOLS === "on") console.error(error);
      say({ is: "failed", job });
    }
  };
  say({ is: "alive" });
}
