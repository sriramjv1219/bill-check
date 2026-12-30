import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { standIn } from "@bill-check/server/stand-in";

// The made-up AI of the test build. It takes the answers of the made-up bills from test-bills/, where they are in Git.

const folders = ["answers", "more-answers", "photo-answers"].map((name) =>
  join(/* turbopackIgnore: true */ process.cwd(), "../../test-bills", name),
);

async function keys() {
  const all = await Promise.all(
    folders.map(async (folder) =>
      Promise.all(
        (await readdir(folder)).map(async (name) =>
          JSON.parse(await readFile(join(folder, name), "utf8")),
        ),
      ),
    ),
  );
  return all.flat();
}

export const madeUpServer = standIn(keys);
