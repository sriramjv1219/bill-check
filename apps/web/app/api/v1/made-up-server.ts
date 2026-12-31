import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { standIn } from "@bill-check/server/stand-in";

// The made-up AI of the test build. It takes the answers of the made-up bills from test-bills/, where they are in Git.

const placeOf = (name: string) =>
  join(/* turbopackIgnore: true */ process.cwd(), "../../test-bills", name);
const folders = ["answers", "more-answers", "photo-answers"].map(placeOf);
const read = async (path: string) => JSON.parse(await readFile(path, "utf8"));

async function keys() {
  const notPrinted = await read(placeOf("not-printed.json"));
  const all = await Promise.all(
    folders.map(async (folder) =>
      Promise.all(
        (await readdir(folder)).map(async (name) => {
          const key = await read(join(folder, name));
          return { ...key, notPrinted: notPrinted[key.bill] };
        }),
      ),
    ),
  );
  return all.flat();
}

export const madeUpServer = standIn(keys);
