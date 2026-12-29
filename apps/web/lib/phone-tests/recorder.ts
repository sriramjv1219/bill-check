import { settings } from "@bill-check/core";
import { check } from "../check/browser";
import { folder, totalSize } from "../readers/files";
import { battery, watchMemory } from "./device";
import { makePdf } from "./made-up-pdf";
import { drawPage } from "./made-up-photo";
import { changes, lookAt, type Look, type Run } from "./run";
import { end, load, save } from "./storage";
import { tests } from "./tests";

// Runs before the app on every page while a phone test is on, and writes down what happens. The app does not know of
// it. It is only in builds with the phone tests, see enabled.mts.

const run = load().current;
if (run && location.pathname !== "/phone-test") record(run);

function record(run: Run) {
  /** The run was finished and saved. The page that is left still tells of things, and they do not count. */
  let over = false;
  const keep = () => {
    if (!over) save({ current: run });
  };
  const { noLimit, slow, firstDownload } = tests[run.test];
  if (noLimit) settings.billLimitSeconds = Infinity;
  if (slow || firstDownload) changeDownloads(!!slow);

  let before: Look | null = null;
  /** When something on the screen last changed, while the app is busy and in sight. */
  let moved: number | null = null;
  const inSight = () => document.visibilityState === "visible";

  /** The spinner turns all the time, so only a change of the words or the bar counts. */
  const movedNow = () => {
    const now = Date.now();
    if (moved !== null && before) {
      const kind = before.tools ? "tools" : "pages";
      if (now - moved > run.quiet[kind]) {
        run.quiet[kind] = now - moved;
        keep();
      }
    }
    moved = before?.busy && inSight() ? now : null;
  };
  new MutationObserver(movedNow).observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: ["aria-valuenow"],
  });

  const look = () => {
    const now = lookAt(check.getState());
    const found = changes(before, now, Date.now());
    // A stage that ends is measured before the next one begins.
    if (before && (before.busy !== now.busy || before.tools !== now.tools))
      movedNow();
    before = now;
    if (now.busy && moved === null && inSight()) moved = Date.now();
    if (!found.length) return;
    run.events.push(...found);
    keep();
    if (found.some(({ is }) => is === "result")) void readBattery();
  };
  check.subscribe(look);

  document.addEventListener("visibilitychange", () => {
    run.events.push({
      at: Date.now(),
      is: inSight() ? "shown" : "hidden",
      finished: before?.finished ?? 0,
      busy: !!before?.busy,
    });
    moved = before?.busy && inSight() ? Date.now() : null;
    keep();
  });

  watchMemory((bytes) => {
    if (bytes <= (run.memory ?? 0)) return;
    run.memory = bytes;
    keep();
  });
  const readBattery = async () => {
    const level = await battery();
    run.battery.from ??= level;
    run.battery.to = level;
    keep();
  };
  void readBattery();

  const finish = async () => {
    await readBattery();
    over = true;
    end(run);
    // Otherwise the bill would be read on behind the page with the tests.
    await check.discard();
    location.replace("/phone-test");
  };
  const show = () => showBar(run, keep, finish);
  if (document.body) show();
  else document.addEventListener("DOMContentLoaded", show);
}

/** A 3G connection brings about 1.6 megabits a second. */
const slowBytes = 200_000;
/** What is sent is compressed to about this size. The app sees the files as they are. */
const sentSize = 20_700_000;

/** The reading tools are downloaded once more, as on the first visit, and as slowly as on 3G if asked. */
function changeDownloads(slow: boolean) {
  const usual = window.fetch;
  const { faster = 1 } = load();
  const bytesPerSecond = slowBytes * faster * (totalSize / sentSize);
  window.fetch = async (address, options) => {
    const isTool =
      typeof address === "string" &&
      address.startsWith(folder) &&
      options?.cache === "default";
    if (!isTool) return usual(address, options);
    const response = await usual(address, { ...options, cache: "reload" });
    if (!slow || !response.body) return response;
    const paced = new TransformStream<Uint8Array, Uint8Array>({
      async transform(chunk, out) {
        for (let at = 0; at < chunk.length; at += 16_384) {
          const piece = chunk.subarray(at, at + 16_384);
          await new Promise((done) =>
            setTimeout(done, (piece.length / bytesPerSecond) * 1000),
          );
          out.enqueue(piece);
        }
      },
    });
    const { status, headers } = response;
    return new Response(response.body.pipeThrough(paced), { status, headers });
  };
}

/** A strip above the app: which test is on, and how to end it. */
function showBar(run: Run, keep: () => void, finish: () => Promise<void>) {
  const { name, pages, pdf } = tests[run.test];
  const bar = document.createElement("div");
  bar.id = "phone-test-bar";
  bar.className =
    "fixed inset-x-0 top-0 z-50 flex h-11 items-center gap-2 bg-primary px-4 text-sm whitespace-nowrap text-primary-foreground";
  // The app begins below it, so that nothing of it is covered.
  document.body.classList.add("pt-11");
  const label = document.createElement("span");
  label.textContent = name;
  label.className = "flex-1 truncate";
  const button = (words: string, act: () => unknown) => {
    const made = document.createElement("button");
    made.type = "button";
    made.textContent = words;
    made.className = "h-9 rounded border px-2 font-semibold";
    made.onclick = act;
    return made;
  };
  bar.append(label);
  if (pages) {
    const count = () => check.getState().files.length;
    const wanted = pdf ? 1 : pages;
    const add = button(
      pdf ? "Add made-up PDF" : "Add made-up pages",
      async () => {
        add.disabled = true;
        run.madeUp = true;
        keep();
        try {
          // It goes on from the pages that are there, also after the phone opened the page again.
          while (count() < wanted) {
            const page = count() + 1;
            label.textContent = pdf
              ? "Making the PDF"
              : `Drawing ${page} of ${pages}`;
            await check.addFiles([
              await (pdf ? makePdf(pages, pdf) : drawPage(page)),
            ]);
            if (count() < page) throw new Error("the page was not added");
          }
          label.textContent = name;
        } catch {
          label.textContent = pdf
            ? "It failed. Try again"
            : `Page ${count() + 1} failed. Try again`;
        }
        add.disabled = false;
      },
    );
    // It has a use only on "Add every page of the bill", and does not mix with the family's own photos.
    const follow = () => {
      const isOpen = check.getState().screen === "upload" && count() < wanted;
      add.hidden = !isOpen || (count() > 0 && !run.madeUp);
    };
    check.subscribe(follow);
    bar.append(add);
    follow();
  }
  bar.append(button("Finish", finish));
  document.body.append(bar);
}
