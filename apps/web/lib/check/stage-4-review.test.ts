import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { judge, type ReadPage } from "@bill-check/core";
import { items } from "@bill-check/core/items";
import { pageOf } from "@bill-check/core/made-up-page";
import { aiPage, type Plan } from "../readers/made-up-phone";
import {
  finish,
  ofAi,
  open,
  part,
  photos,
  says,
  withDoubts,
} from "./made-up-reading";

// What the review of Stage 4 of F5 found in the second looks. Each of these ended otherwise before.

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Opened = ReturnType<typeof open>;
const requests = (bill: Opened) =>
  bill.sent
    .filter(({ route }) => route === "read")
    .map(({ body: { look, want }, about }) =>
      [about!.file, look, want].filter(Boolean).join(" "),
    );
const seen = (bill: Opened) =>
  judge(bill.view().bill, bill.view().pages, items)!.seen!;
const trustOf = (bill: Opened, page = 1) =>
  seen(bill)[page - 1]!.rows.map(({ figures }) => figures.amount!.trust);
const nothing = () => ({ words: [], shape: 0.7 });

/** AI reads one amount of the page wrong, so its total does not fit, and all of it is looked at again. */
const wrong = () => {
  const page = aiPage(1, 5, { totals: { gross: "30.00" } }) as ReadPage;
  return {
    ...page,
    rows: page.rows.map((row, i) =>
      i === 3 ? { ...row, amount: "18.00" } : row,
    ),
  };
};

/** Goes on with these files, as "Read my bill" does after they changed. */
async function goOn(bill: Opened) {
  bill.vault.original = async (place: number) =>
    new TextEncoder().encode(`photo ${place}`);
  Object.assign(bill.view(), await bill.reading.begin());
  await finish(bill.reading.run());
}

test("1. a clearer photo has nothing of what AI said about the photo before it", async () => {
  const bill = open(photos(1), {
    sees: nothing,
    replies: says([ofAi(wrong()), ofAi(part(1, 5)), ofAi(aiPage(1, 5))]),
  });
  await bill.read();
  await bill.look();
  const before = trustOf(bill);
  expect(before).toContain("read_twice");
  bill.files.push({
    ...bill.files[0]!,
    place: 2,
    name: "photo 2",
    instead: { file: 1, at: 1 },
  });
  await goOn(bill);
  expect(bill.view().bill.looks).toEqual([]);
  // One reading alone never makes a figure trusted.
  expect(trustOf(bill)).not.toContain("read_twice");
});

test("1. a page that gets another number keeps its second look, and the page after it has none of it", async () => {
  const bill = open(photos(2), {
    sees: (_, picture) => (picture === "photo 1" ? pageOfFive() : nothing()),
    replies: says([ofAi(wrong()), ofAi(part(1, 5))]),
  });
  await bill.read();
  await bill.look();
  const before = trustOf(bill, 2);
  expect(before).toContain("read_twice");
  bill.plan.sees = pageOfFive;
  bill.files.splice(0, 1);
  bill.files.push({ ...bill.files[0]!, place: 3, name: "photo 3" });
  await goOn(bill);
  expect(bill.view().bill.looks!.map(({ page }) => page)).toEqual([1]);
  expect(trustOf(bill, 1)).toEqual(before);
  expect(seen(bill)[1]!.gaps).toEqual([]);
});
const pageOfFive = () => withDoubts(5)("paddle", "", 1) as never;

test("1. a cut-out and a correction stay with their row when the page gets another number", async () => {
  const bill = open(photos(2), {
    sees: (reader, picture, count) =>
      withDoubts(5, ...(picture === "photo 2" ? [2] : []))(
        reader,
        picture,
        count,
      ),
    replies: says([ofAi(part(1, 5))]),
  });
  await bill.read();
  await bill.look();
  expect(bill.page(2).crops![0]!.ids).toEqual(["2.p1"]);
  bill.files.splice(0, 1);
  await goOn(bill);
  expect(bill.page(1).crops![0]!.ids).toEqual(["1.p1"]);
  expect(trustOf(bill)).toEqual(Array(5).fill("read_twice"));
});

/** Twelve rows with a total. The second reader has a quantity and most amounts wrong, and the total proves the first. */
const twelve = (isBad: boolean) =>
  pageOf([
    {
      no: "#",
      name: "Particulars",
      qty: "Qty",
      rate: "Rate",
      amount: "Amount",
    },
    "CONSUMABLES",
    ...Array.from({ length: 12 }, (_, i) => ({
      no: String(i + 1),
      name: `Gauze Swab ${"ABCDEFGHIJKL"[i]}`,
      qty: isBad && i === 1 ? "3" : "2",
      rate: `${i + 1}.00`,
      amount: `${isBad && i > 4 ? 9 : ""}${2 * (i + 1)}.00`,
    })),
    { name: "Total", amount: "156.00" },
  ]);

test("2. S49.2 a cut-out shows that most of the page is doubtful: the page is sent after all", async () => {
  const found = part(1, 5);
  found.rows.splice(3, 0, {
    ...found.rows[0]!,
    serial: null,
    text: "Oxygen Mask",
    rate: "7.00",
    amount: "14.00",
  });
  const bill = open(photos(1), {
    sees: (reader) => twelve(reader === "tesseract"),
    replies: says([
      ofAi(found),
      ofAi(aiPage(1, 12, { totals: { gross: "156.00" } })),
    ]),
  });
  await bill.read();
  expect(bill.results()).toEqual(["read"]);
  await bill.look();
  expect(requests(bill).slice(0, 2)).toEqual(["1 check rows", "1 retake"]);
  expect(bill.page(1).results.O3).toMatchObject({ ok: true });
  expect(bill.results()).toEqual(["read"]);
});

/** Twelve rows, of which the phone missed these between the third and the fourth. AI has them in every answer. */
function missed(names: [string, number][]) {
  const cut = part(1, 5);
  const page = aiPage(1, 12, { totals: { gross: "156.00" } }) as ReadPage;
  const row = ([text, rate]: [string, number]) => ({
    ...cut.rows[0]!,
    serial: null,
    text,
    rate: `${rate}.00`,
    amount: `${2 * rate}.00`,
  });
  cut.rows.splice(3, 0, ...names.map(row));
  page.rows.splice(
    3,
    0,
    ...names.map((one) => ({ ...row(one), section: "CONSUMABLES" })),
  );
  return { cut, page };
}

test("a row that a cut-out and then the whole page have is one row, seen twice, without a gap", async () => {
  const names: [string, number][] = [
    ["Oxygen Mask", 7],
    ["Nebuliser Kit", 9],
  ];
  const { cut, page } = missed(names);
  const bill = open(photos(1), {
    sees: (reader) => twelve(reader === "tesseract"),
    replies: says([ofAi(cut), ofAi(page), ofAi(cut)]),
  });
  await bill.read();
  await bill.look();
  const [{ rows, gaps }] = seen(bill) as [ReturnType<typeof seen>[number]];
  expect(gaps).toEqual([]);
  expect(rows).toHaveLength(14);
  expect(rows.slice(3, 5).map(({ figures }) => figures.amount!.trust)).toEqual([
    "read_twice",
    "read_twice",
  ]);
});

test("S49.2 what a cut-out answered is not asked again after the whole page, and a page is counted once", async () => {
  const { cut, page } = missed([["Oxygen Mask", 7]]);
  // Every reading has another figure in the second row, so it stays doubtful.
  Object.assign(cut.rows[1]!, { qty: "4", amount: "5.00" });
  Object.assign(page.rows[1]!, { qty: "5", amount: "6.00" });
  const bill = open(photos(1), {
    sees: (reader) => twelve(reader === "tesseract"),
    replies: says([ofAi(cut), ofAi(page), ofAi(part(1, 12))], {
      extraLooks: 6,
    }),
  });
  await bill.read();
  await bill.look();
  const asked = (bill.view().bill.looks ?? []).flatMap(({ ids }) => ids);
  const before = bill.page(1).crops!.flatMap(({ ids }) => ids);
  expect(before.filter((id) => asked.includes(id))).toEqual([]);
  expect(
    bill.sent.flatMap(({ route, body }) =>
      route === "read" ? [] : (body.totalPages ?? []),
    ),
  ).toEqual([1]);
});

test("S50.2 a picture that is gone in the second look takes nothing of what was read", async () => {
  const { cut, page } = missed([["Oxygen Mask", 7]]);
  const bill = open(photos(1), {
    sees: (reader) => twelve(reader === "tesseract"),
    replies: says([ofAi(cut), ofAi(page)]),
  });
  await bill.read();
  const { original } = bill.vault;
  let times = 0;
  bill.vault.original = async (place) => {
    if (++times > 1) throw new Error("the photo is damaged");
    return original(place);
  };
  await bill.look();
  expect(bill.page(1)).toMatchObject({ canDraw: true, handledAs: "photo" });
  expect(bill.page(1).results.O3).toMatchObject({ ok: false });
  expect(seen(bill)[0]!.rows.length).toBeGreaterThanOrEqual(12);
});

test("3. S50.2 without the item list, a page still waits for a signal", async () => {
  const bill = open(
    photos(1),
    { sees: nothing, online: false } as Partial<Plan>,
    undefined,
    async () => {
      throw new Error("the item list did not load");
    },
  );
  expect(await bill.read()).toBe("signal");
  expect(bill.view().now).toMatchObject({ stage: "signal", pages: [1] });
});

test("7. S50.2 after a reload the password is not given: nothing is noted, and Try again asks for it", async () => {
  const plan: Partial<Plan> = {
    text: () => null,
    sees: withDoubts(5, 2),
    replies: says([ofAi(part(1, 5))]),
  };
  const first = open(["pdf password secret"], plan);
  first.answers.push("secret");
  await first.read();

  const bill = open(["pdf password secret"], plan, first.store);
  await bill.read();
  expect(await bill.look()).toBe("done");
  expect(bill.asked).toHaveLength(1);
  expect(bill.page(1)).toMatchObject({ canDraw: true, handledAs: "photo" });
  expect(bill.page(1).crops ?? []).toEqual([]);
  expect(bill.view().bill.noHelp).toBeNull();

  bill.answers.push("secret");
  await bill.look();
  expect(bill.page(1).crops).toHaveLength(1);
});
