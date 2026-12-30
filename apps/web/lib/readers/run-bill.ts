import {
  askedSoFar,
  billStateOf,
  carryTo,
  cutOutOf,
  halvesOf,
  isFinished,
  isTooSlow,
  joinHalves,
  judge,
  hasRows,
  looksWanted,
  mostPages,
  mostPicture,
  namesOf,
  nextFor,
  nextStep,
  readingsOfPage,
  type BillRecord,
  type CutOut,
  type Judged,
  type LookTarget,
  type NoHelp,
  type PageRecord,
  type ReadPage,
  type ReadRequest,
  type Reading,
  type StepResult,
  type TextPiece,
} from "@bill-check/core";
import { CannotOpen } from "../check/picture";
import { createAi, NoAnswer, NoSignal, Refused } from "./ask-ai";
import type { Part, SentPage } from "./phone";
import { cannotDraw, createPageRunner, Unfit, type Desk } from "./run-page";

// Reads a whole bill: every page on the phone first, then AI help for what is left. For each page it does what
// nextReading says, until nothing more can be tried.

/** The bill while it is read. The check keeps it, saves it and shows it. */
export type Book = {
  bill: () => BillRecord;
  pages: () => PageRecord[];
  saveBill: (changes: Partial<BillRecord>) => Promise<void>;
  /** Changes the page with this index, and saves it before it goes on. */
  savePage: (index: number, changes: Partial<PageRecord>) => Promise<void>;
  /** Only shown, never saved. */
  show: (now: Now) => void;
};

/** What is going on, for the screen. */
export type Now =
  /** The readers are on their way. The share is what has arrived. */
  | { stage: "tools"; share: number }
  /** The phone reads this page. "longer": the 4 minutes are over, and AI cannot help. */
  | { stage: "device"; page: number; longer: boolean }
  /** AI helps with these pages. */
  | { stage: "help"; pages: number[] }
  /** Doubtful rows, totals and dates are looked at once more. */
  | { stage: "looks"; done: number; all: number }
  /** These pages wait for a signal. */
  | { stage: "signal"; pages: number[] }
  /** The family is asked whether to download the readers on mobile data. */
  | { stage: "download" };

/** Why reading stopped. "done" can still mean that pages were not read. */
export type Outcome = "done" | "signal" | "download";

/** The password of a PDF is not known any more, after a reload, and the family did not give it again. */
class Locked extends Error {}

type AiReading = Extract<Reading, { do: "ai" }>;
type Task = { index: number; next: AiReading };
/** A page that needs AI. */
type Needy = Pick<Task, "index">;
/** What a request says about its page beside the picture. */
type About = Pick<SentPage, "half" | "parts">;

const wholePage: Part = { from: 0, to: 1 };
/** Two halves that share about five rows. */
const halves: Part[] = [
  { from: 0, to: 0.57 },
  { from: 0.43, to: 1 },
];
/** The heights in which a page can be sent. A smaller one only if the larger is too much. */
const heights = [2000, 1600, 1200];

/** The widths of a cut-out, in the same way. */
const widths = [3000, 2000, 1200];

const failed = (error: StepResult["error"]): StepResult => ({
  ok: false,
  why: null,
  error,
});
const worked: StepResult = { ok: true, why: null };

/**
 * "pages" reads every page. "looks" comes after the family has seen the first look: it has the doubtful parts looked at
 * once more. What is looked at is decided by nextReading and nextStep, in packages/core.
 */
export async function runBill(
  book: Book,
  given: Desk,
  part: "pages" | "looks" = "pages",
): Promise<Outcome> {
  const { phone, signal } = given;
  /** The PDFs whose password the family did not give this time. */
  const locked = new Set<number>();
  const desk: Desk = {
    ...given,
    async password(file, wrong) {
      const password = await given.password(file, wrong);
      if (password === null) locked.add(file);
      return password;
    },
  };
  const runner = createPageRunner(desk);
  const ai = createAi(phone, signal);
  const screenMayTurnOff = phone.keepScreenOn();
  const { bill, pages, savePage, saveBill } = book;

  const next = (index: number) => nextFor(bill(), pages()[index]!, index + 1);
  const waiting = () =>
    pages().flatMap((page, index) => {
      if (page.leftOut) return [];
      return isFinished(bill(), page, index + 1) ? [] : [index];
    });
  const isLookNext = (reading: Reading) =>
    reading.do === "ai" && reading.step === "O2";

  /** The pages that still need AI, also those of which only a part is looked at again. */
  let needy = () => [
    ...waiting(),
    ...pages().flatMap((page, index) =>
      !page.leftOut && isLookNext(next(index)) ? [index] : [],
    ),
  ];
  const noHelp = (error: Refused, all: boolean) => {
    const known = ["DAILY_LIMIT", "MONTHLY_LIMIT", "COST_LIMIT"] as const;
    const code = known.find((one) => one === error.code) ?? "BUSY";
    const wait = error.retryAfterSeconds;
    const from = wait === null ? null : phone.now() + wait * 1000;
    return saveBill({ noHelp: { code, from, all } satisfies NoHelp });
  };

  /** Whether photos can be read here is found out once, before the first one. */
  async function checkPhone() {
    const { deviceUnfit, download } = bill();
    const toSave =
      deviceUnfit === "data_saver" || deviceUnfit === "slow_network";
    if (deviceUnfit && !toSave) return;
    const have = await phone.haveTools();
    const lacks = phone.lacks();
    // A connection that was found to be slow, or a download that was declined, stays so until the family agrees.
    const before =
      deviceUnfit === "slow_network" || download === "declined"
        ? deviceUnfit
        : null;
    // What is already here is always used.
    const saves =
      have || download === "agreed" ? null : (phone.saves() ?? before);
    const found = lacks ?? saves;
    if (found !== deviceUnfit) await saveBill({ deviceUnfit: found });
  }

  async function onPhone(index: number, step: "P1" | "O1") {
    const longer = () => isTooSlow(bill());
    const device = () =>
      book.show({ stage: "device", page: index + 1, longer: longer() });
    let have = step === "P1" || (await phone.haveTools());
    if (have) device();
    else book.show({ stage: "tools", share: 0 });
    await savePage(index, { running: step });
    try {
      const changes = await runner.run(
        step,
        pages()[index]!,
        carryTo(pages(), index),
        bill(),
        (changes) => savePage(index, changes),
        (share) => {
          desk.progress();
          if (have) return;
          have = share >= 1;
          if (have) device();
          else book.show({ stage: "tools", share });
        },
      );
      if (Object.keys(changes).length) await saveBill(changes);
    } catch (error) {
      if (!(error instanceof Unfit)) {
        // The page did not close, so this is no interruption. If even this cannot be saved, the first error counts.
        if (!signal.aborted)
          await savePage(index, { running: null }).catch(() => {});
        throw error;
      }
      await saveBill({ deviceUnfit: error.why });
    }
    await savePage(index, { running: null });
    desk.progress();
  }

  /** Asks for help with all pages that need it. Returns false if it was refused. */
  async function reserve(tasks: Needy[], again = false): Promise<boolean> {
    try {
      const token = (!again && bill().token) || (await ai.session());
      const added = tasks.filter(
        ({ index }) => again || !pages()[index]!.reserved,
      );
      const before = again ? 0 : bill().pagesReserved;
      if (!added.length) return true;
      if (token !== bill().token) await saveBill({ token });
      // Pages that were removed or replaced since still count, but a bill never needs more than this.
      const total = Math.min(mostPages, before + added.length);
      const { extraLooks, secondReader } = await ai.allowance(token, total);
      await saveBill({
        extraLooks,
        secondReader,
        pagesReserved: total,
        ...(again ? { looksUsed: 0 } : {}),
      });
      for (const { index } of added) await savePage(index, { reserved: true });
      desk.progress();
      return true;
    } catch (error) {
      if (error instanceof NoSignal) throw error;
      if (error instanceof NoAnswer) await noHelp(new Refused("BUSY"), true);
      else if (error instanceof Refused) {
        if (error.code === "BAD_TOKEN" && !again) return reserve(tasks, true);
        const isLimit = /DAILY|MONTHLY/.test(error.code);
        await noHelp(error, !isLimit);
        // Pages that were granted earlier can still be read.
        return isLimit;
      } else throw error;
      return false;
    }
  }

  /** Sends one request. It is noted before, so after a reload it is known that the first look may be used up. */
  async function ask(
    index: number,
    request: Omit<ReadRequest, "firstForPage">,
    about: About = {},
  ): Promise<ReadPage> {
    let renewed = false;
    for (;;) {
      const first = !pages()[index]!.asked;
      const { looksUsed, extraLooks, token } = bill();
      if (!first && looksUsed >= extraLooks) throw new Refused("NO_LOOKS_LEFT");
      if (first) await savePage(index, { asked: true });
      else await saveBill({ looksUsed: looksUsed + 1 });
      try {
        const { file, at } = pages()[index]!;
        const page = await ai.read(
          token!,
          { ...request, firstForPage: first } as ReadRequest,
          { file, at, ...about },
        );
        desk.progress();
        return page;
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        const { code } = error;
        // The server gave the look back.
        if (code === "BUSY" || code === "BAD_TOKEN") {
          if (first) await savePage(index, { asked: false });
          else await saveBill({ looksUsed });
        }
        if (code !== "BAD_TOKEN" || renewed) throw error;
        renewed = true;
        const left = needy().map((index) => ({ index }));
        if (!(await reserve(left, true)) || !pages()[index]!.reserved)
          throw new Refused("BUSY");
      }
    }
  }

  /** What a page has used of its first look and of the bill's extra looks. */
  const used = (index: number) => ({
    asked: pages()[index]!.asked,
    looksUsed: bill().looksUsed,
  });

  /** Requests that did not get through for want of a signal use up no look. */
  async function giveBack(index: number, before: ReturnType<typeof used>) {
    if (!before.asked) await savePage(index, { asked: false });
    // A new token starts the count again, so it never goes up here.
    const looksUsed = Math.min(before.looksUsed, bill().looksUsed);
    if (looksUsed !== bill().looksUsed) await saveBill({ looksUsed });
  }

  /** Asks once more after a bad answer or none. The signal can be gone although the phone does not say so. */
  async function askTwice(...what: Parameters<typeof ask>): Promise<ReadPage> {
    const [index] = what;
    let before = used(index);
    try {
      try {
        return await ask(...what);
      } catch (error) {
        const isBad = error instanceof Refused && error.code === "BAD_READING";
        if (!isBad && !(error instanceof NoAnswer)) throw error;
        // AI may have worked on it. Then its look is used.
        if (isBad || (error instanceof NoAnswer && error.late))
          before = used(index);
      }
      try {
        return await ask(...what);
      } catch (error) {
        const isGone = error instanceof NoAnswer && !error.late;
        throw isGone ? new NoSignal() : error;
      }
    } catch (error) {
      if (error instanceof NoSignal) await giveBack(index, before);
      throw error;
    }
  }

  async function sendText({ index, next }: Task) {
    const text = await runner.textOf(pages()[index]!);
    signal.throwIfAborted();
    const pieces = (text?.words ?? []).map((word, n): TextPiece => ({
      n,
      text: word.text,
      x: word.left,
      y: word.top,
    }));
    if (!pieces.length) return { result: { ok: false, why: null }, page: null };
    const page = await askTwice(index, {
      look: "first",
      kind: "text",
      why: next.why,
      pieces,
    } as Omit<ReadRequest, "firstForPage">);
    const ok = page.pdfCheck === "passed";
    return { result: { ok, why: null }, page: ok ? page : null };
  }

  async function sendPicture(
    { index, next }: Task,
    picture: Blob,
    half?: 1 | 2,
  ): Promise<ReadPage> {
    const part = half ? halves[half - 1]! : wholePage;
    let drawn = false;
    for (const height of heights) {
      const jpeg = await phone.toSend(picture, height, part).catch((error) => {
        // Damaged, or too large for the memory of this phone. A smaller one can still work.
        if (error instanceof CannotOpen) return null;
        throw error;
      });
      signal.throwIfAborted();
      if (!jpeg) continue;
      drawn = true;
      if (jpeg.length > mostPicture) continue;
      try {
        return await askTwice(
          index,
          {
            look: half ? "half" : next.look,
            kind: "image",
            why: next.why,
            jpeg: toBase64(jpeg),
          } as Omit<ReadRequest, "firstForPage">,
          { half },
        );
      } catch (error) {
        const tooLarge =
          error instanceof Refused && error.code === "PAGE_TOO_LARGE";
        if (!tooLarge) throw error;
      }
    }
    // Without a picture only this page fails, not the help for the others.
    throw new Refused(drawn ? "BAD_REQUEST" : "BAD_READING");
  }

  async function sendPage(task: Task, picture: Blob) {
    try {
      const page = await sendPicture(task, picture);
      return { result: worked, page };
    } catch (error) {
      if (!(error instanceof Refused) || error.code !== "PAGE_CUT_OFF")
        throw error;
      // A long page: two halves that share some rows.
      const read: ReadPage[] = [];
      let notBill: Refused | null = null;
      for (const half of [1, 2] as const)
        try {
          read.push(await sendPicture(task, picture, half));
        } catch (error) {
          if (!(error instanceof Refused) || error.code !== "NOT_A_BILL")
            throw error;
          notBill = error;
        }
      if (notBill && !read.length) throw notBill;
      // If only one half is a bill, nobody can tell whether a row is missing between them.
      const page = read.length === 2 ? joinHalves(read[0]!, read[1]!) : null;
      return page
        ? { result: worked, page }
        : { result: failed("BAD_READING"), page: null };
    }
  }

  /**
   * Works out for the whole bill what is still doubtful, and keeps it with each page, where nextReading finds it. Null
   * for a bill of PDF text, and for one that cannot be checked: then nothing is looked at again.
   */
  async function findDoubts(): Promise<Judged | null> {
    if (!pages().some(({ handledAs }) => handledAs === "photo")) return null;
    const items = await desk.items().catch((error) => {
      // While the pages are read, they go on without it. The result waits for it, and then this is worked out.
      if (part === "looks" || signal.aborted) throw error;
      return null;
    });
    signal.throwIfAborted();
    if (!items) return null;
    const judged = judge(bill(), pages(), items);
    // F5 Q18: answered by the founder on 30 December 2026. A family that went on to the bill check may have set something right. That alone sends nothing, so
    // a page that was read before keeps what was doubtful then.
    const isKept = part === "pages" && bill().firstLookLeft;
    for (const [index, page] of pages().entries()) {
      if (isKept && page.doubts) continue;
      const doubts = judged?.evidence.pages.get(index + 1);
      if (JSON.stringify(doubts) !== JSON.stringify(page.doubts))
        await savePage(index, { doubts });
    }
    return judged;
  }

  /** Has AI read one page. A result is saved only if AI answered, or was asked as often as it can be. */
  async function withHelp(task: Task) {
    const { index, next } = task;
    const { step } = next;
    const save = (result: StepResult, page: ReadPage | null) =>
      savePage(index, {
        ai: page,
        results: { ...pages()[index]!.results, [step]: result },
      });
    try {
      if (step === "P2") {
        const { result, page } = await sendText(task);
        return await save(result, page);
      }
      const picture = await runner.pictureOf(pages()[index]!);
      if (!picture) {
        // What the phone read of it stays, if only its password is not known any more.
        if (part === "looks" && locked.has(pages()[index]!.file)) return;
        // The phone has read this page already, and that stays. Only the help failed.
        if (part === "looks" || pages()[index]!.results.O1?.ok)
          return await save(failed("BAD_READING"), null);
        return await savePage(index, cannotDraw(pages()[index]!));
      }
      await savePage(index, { handledAs: "photo" });
      const { result, page } = await sendPage(task, picture);
      await save(result, page);
    } catch (error) {
      if (error instanceof NoAnswer) return save(failed("BAD_READING"), null);
      if (!(error instanceof Refused)) throw error;
      switch (error.code) {
        case "NOT_A_BILL": {
          // What the phone read of the page is not thrown away. It is shown, and the page counts as not checked.
          const { photo } = pages()[index]!;
          const hasRead = hasRows(pages()[index]!) || !!photo?.totals.length;
          const isKept = step === "P2" || hasRead;
          return save(isKept ? failed(undefined) : worked, null);
        }
        case "UNREADABLE":
          return save(failed("UNREADABLE"), null);
        case "BAD_READING":
        case "PAGE_CUT_OFF":
        // This page could not be sent. That says nothing about the help for the others.
        case "BAD_REQUEST":
        case "PAGE_TOO_LARGE":
          return save(failed("BAD_READING"), null);
        case "NO_LOOKS_LEFT":
          return saveBill({ looksUsed: bill().extraLooks });
        default:
          return noHelp(error, true);
      }
    }
  }

  /** A picture of some strips of a page, or of all of it. */
  async function sendPart(
    index: number,
    { look, why }: { look: "check" | "again"; why: LookTarget["why"] },
    { want, parts, items }: CutOut,
  ): Promise<ReadPage> {
    const page = pages()[index]!;
    const picture = await runner.pictureOf(page);
    if (!picture)
      throw locked.has(page.file) ? new Locked() : new Refused("BAD_READING");
    let drawn = false;
    for (const [i, height] of heights.entries()) {
      const job = parts
        ? phone.cutOut(picture, page.pose, parts, widths[i]!)
        : phone.toSend(picture, height, wholePage);
      const jpeg = await job.catch((error) => {
        if (error instanceof CannotOpen) return null;
        throw error;
      });
      signal.throwIfAborted();
      if (!jpeg) continue;
      drawn = true;
      if (jpeg.length > mostPicture) continue;
      const request = {
        look,
        kind: "image",
        why,
        jpeg: toBase64(jpeg),
        want,
        items,
      } as Omit<ReadRequest, "firstForPage">;
      try {
        return await askTwice(index, request, {
          ...(parts && { parts }),
        });
      } catch (error) {
        const tooLarge =
          error instanceof Refused && error.code === "PAGE_TOO_LARGE";
        if (!tooLarge) throw error;
      }
    }
    throw new Refused(drawn ? "BAD_REQUEST" : "BAD_READING");
  }

  /** What came of a request for a part. "cut off" is an answer too: then the rows are asked for in two halves. */
  type Answer = ReadPage | "failed" | "cut off" | "no help";

  async function askPart(
    ...what: Parameters<typeof sendPart>
  ): Promise<Answer> {
    try {
      return await sendPart(...what);
    } catch (error) {
      if (error instanceof NoAnswer) return "failed";
      // Nobody was asked, so nothing is noted. "Try again" asks for the password once more.
      if (error instanceof Locked) return "no help";
      // The result is there already. So the family is not made to wait for a signal.
      if (error instanceof NoSignal) {
        await noHelp(new Refused("BUSY"), true);
        return "no help";
      }
      if (!(error instanceof Refused)) throw error;
      switch (error.code) {
        case "PAGE_CUT_OFF":
          return "cut off";
        case "NOT_A_BILL":
        case "UNREADABLE":
        case "BAD_READING":
        case "BAD_REQUEST":
        case "PAGE_TOO_LARGE":
          return "failed";
        case "NO_LOOKS_LEFT":
          await saveBill({ looksUsed: bill().extraLooks });
          return "no help";
        default:
          await noHelp(error, true);
          return "no help";
      }
    }
  }

  /** The rows in two halves, if the answer about all of them was cut off and there are looks for both. */
  const splitIn = (
    target: Pick<LookTarget, "want" | "ids">,
    isHalf: boolean,
  ) =>
    !isHalf && bill().extraLooks - bill().looksUsed >= 2
      ? halvesOf(target)
      : null;

  /** One cut-out of a page that the phone read. It is saved as soon as it has ended. */
  async function sendCrop(
    index: number,
    { targets: [target] }: AiReading,
    judged: Judged,
  ) {
    const { want, why } = target!;
    const items = await desk.items();
    const page = () => pages()[index]!;
    const crops = () => page().crops ?? [];
    const { aiWhy } = page();
    if (!aiWhy.includes(why)) await savePage(index, { aiWhy: [...aiWhy, why] });
    const cut = (ids: string[]) =>
      cutOutOf(
        judged.seen![index]!,
        page(),
        { want, ids },
        items,
        judged.seen!,
      );
    let own = cut(target!.ids);
    let left: string[] | undefined;
    let answer = await askPart(index, { look: "check", why }, own);
    if (answer === "cut off") {
      const isHalf = crops().some((crop) => crop.want === want);
      const halves = splitIn(target!, isHalf);
      if (halves) {
        [, left] = halves;
        own = cut(halves[0]);
        answer = await askPart(index, { look: "check", why }, own);
      }
    }
    if (answer === "no help") return;
    const read = typeof answer === "object" ? answer : null;
    const { ids, around } = own;
    await savePage(index, {
      crops: [
        ...crops(),
        { want, why, ids, around, page: read, ...(left && { left }) },
      ],
    });
  }

  /** A second or third look, after AI read the whole page, or to confirm an amount. */
  async function sendLook(
    look: "check" | "again",
    target: LookTarget,
    judged: Judged,
  ) {
    const { page: number, want, why } = target;
    const index = number - 1;
    const items = await desk.items();
    /** Without those that this one takes the place of: they were on their way when the page was closed. */
    const others = () =>
      (bill().looks ?? []).filter(({ state }) => state !== "sent");
    const isHalf = others().some(
      (one) =>
        one.half &&
        one.page === number &&
        one.want === want &&
        one.look === look &&
        one.why === why,
    );
    const send = async (ids: string[], half: boolean): Promise<Answer> => {
      const cut = cutOutOf(
        judged.seen![index]!,
        pages()[index]!,
        { want, ids },
        items,
        judged.seen!,
      );
      const record = {
        file: pages()[index]!.file,
        at: pages()[index]!.at,
        ...{ page: number, want, why, look, ids, around: cut.around },
        after: readingsOfPage(pages()[index]!).length,
        ...(half && { half: true as const }),
      };
      const save = (
        state: "sent" | "read" | "failed",
        reading: ReadPage | null,
      ) => saveBill({ looks: [...others(), { ...record, state, reading }] });
      await save("sent", null);
      const answer = await askPart(index, { look, why }, cut);
      if (
        answer === "no help" ||
        (answer === "cut off" && !half && splitIn(target, isHalf))
      )
        // Nothing came of it, so it is as if it was never sent.
        await saveBill({ looks: others() });
      else if (typeof answer === "object") await save("read", answer);
      else await save("failed", null);
      return answer;
    };
    const answer = await send(target.ids, isHalf);
    const halves = answer === "cut off" ? splitIn(target, isHalf) : null;
    // The other half is still open, so nextStep asks for it.
    if (halves) await send(halves[0], true);
  }

  async function lookAgain(): Promise<Outcome> {
    /** Also those from before a reload. */
    const all = new Set(askedSoFar(bill(), pages()));
    for (;;) {
      signal.throwIfAborted();
      const judged = await findDoubts();
      if (!judged) return "done";
      const open = pages().map((page): PageRecord =>
        locked.has(page.file) ? { ...page, leftOut: "family" } : page,
      );
      const { cuts, targets } = looksWanted(bill(), open, judged);
      const names = new Set(namesOf(targets));
      for (const name of names) all.add(name);
      // A cut-out can show that more of its page is doubtful than was known. Then the whole page is read after all.
      const whole = open.flatMap((page, index) => {
        const reading = next(index);
        return !page.leftOut && reading.do === "ai" && !isLookNext(reading)
          ? [{ index, next: reading }]
          : [];
      });
      const asks = [
        ...targets.map(({ page }) => page - 1),
        ...whole.map(({ index }) => index),
      ];
      const tasks = [...new Set(asks)].map((index) => ({ index }));
      needy = () => tasks.map(({ index }) => index);
      const [crop] = whole.length ? [] : cuts;
      const step =
        crop || whole.length
          ? null
          : nextStep(billStateOf(bill(), open, judged));
      const index =
        whole[0]?.index ??
        crop?.index ??
        (step?.do === "look" ? step.targets[0]!.page - 1 : null);
      if (index === null) return "done";
      runner.stopReaders();
      book.show({ stage: "looks", done: all.size - names.size, all: all.size });
      if (!pages()[index]!.reserved) {
        // Without a signal the result stands as it is, like after any other look that did not get through.
        await reserve(tasks).catch((error) => {
          if (!(error instanceof NoSignal)) throw error;
          return noHelp(new Refused("BUSY"), true);
        });
        continue;
      }
      if (whole[0]) {
        const { aiWhy } = pages()[index]!;
        const { why } = whole[0].next;
        if (!aiWhy.includes(why))
          await savePage(index, { aiWhy: [...aiWhy, why] });
        await withHelp(whole[0]).catch((error) => {
          if (!(error instanceof NoSignal)) throw error;
          return noHelp(new Refused("BUSY"), true);
        });
      } else if (crop) {
        await sendCrop(index, crop.next, judged);
        const after = await findDoubts();
        const { crops = [], doubts, results } = pages()[index]!;
        // One result for all cut-outs of the page, once the last of them has ended.
        if (after && crops.length && !doubts?.targets.length && !results.O2)
          await savePage(index, {
            results: {
              ...results,
              O2: crops.some(({ page }) => page)
                ? worked
                : failed("BAD_READING"),
            },
          });
      } else if (step?.do === "look")
        await sendLook(step.look, step.targets[0]!, judged);
    }
  }

  try {
    if (part === "looks") return await lookAgain();
    let checked = false;
    for (;;) {
      signal.throwIfAborted();
      const open = waiting();
      // A page with text but no amount counts as read, with nothing on it to check. F4 will ask about it.
      const asks = open.find((index) => next(index).do === "ask_keep");
      if (asks !== undefined) {
        await savePage(asks, { keptAnyway: true });
        continue;
      }
      const onDevice = open.find((index) => next(index).do === "device");
      const step = onDevice === undefined ? null : next(onDevice);
      const needsReaders =
        (step?.do === "device" && step.step === "O1") ||
        open.some((index) => pages()[index]!.handledAs === "photo");
      if (needsReaders && !checked) {
        checked = true;
        await checkPhone();
        continue;
      }
      if (onDevice !== undefined && step?.do === "device") {
        await onPhone(onDevice, step.step);
        continue;
      }
      // How much of a page is doubtful can depend on every other page, so it is known once the phone is done.
      await findDoubts();
      const tasks = waiting().flatMap((index): Task[] => {
        const reading = next(index);
        return reading.do === "ai" ? [{ index, next: reading }] : [];
      });
      if (!tasks.length) break;
      runner.stopReaders(); // before any request, to give the memory back
      const numbers = tasks.map(({ index }) => index + 1);
      book.show({ stage: "help", pages: numbers });
      try {
        for (const { index, next } of tasks) {
          const { aiWhy } = pages()[index]!;
          if (!aiWhy.includes(next.why))
            await savePage(index, { aiWhy: [...aiWhy, next.why] });
        }
        // The pages that only need a part looked at again are asked for together with these.
        if (!(await reserve(needy().map((index) => ({ index }))))) continue;
        for (const task of tasks) {
          // Something can have changed since, such as a limit that was reached.
          const now = next(task.index);
          if (now.do === "ai" && now.step === task.next.step)
            await withHelp({ ...task, next: now });
        }
      } catch (error) {
        if (!(error instanceof NoSignal)) throw error;
        const still = tasks
          .map(({ index }) => index + 1)
          .filter((number) => waiting().includes(number - 1));
        book.show({ stage: "signal", pages: still });
        return "signal";
      }
    }
    const { deviceUnfit, download, noHelp: refused } = bill();
    const savedData =
      deviceUnfit === "data_saver" || deviceUnfit === "slow_network";
    // A scan is a PDF page until it is drawn, and the readers can still draw and read it.
    const unread = pages().some(
      ({ handledAs, results, canDraw, leftOut }) =>
        (handledAs === "photo" ||
          (results.P1?.ok === false && !results.P2?.ok && canDraw)) &&
        !results.O1 &&
        !results.O3?.ok &&
        !leftOut,
    );
    if (savedData && !download && refused && unread) {
      book.show({ stage: "download" });
      return "download";
    }
    return "done";
  } finally {
    runner.stop();
    screenMayTurnOff();
  }
}

function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000)
    text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}
