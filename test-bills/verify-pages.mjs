// Checks the keys of the F4 bills against what their PDFs print. It shares no code with pages.mjs or the app, so a
// mistake in one shows up here. Run:  node test-bills/verify-pages.mjs
import { readdirSync, readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const folder = new URL("./", import.meta.url);
const keys = new URL("page-answers/", folder);
const money = /\d[\d,]*\.\d\d/g;
const rupees = (value) =>
  (value / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });

/** The text of each page of a PDF, one line of print after the other. */
async function pagesOf(url) {
  const pdf = await getDocument({ data: new Uint8Array(readFileSync(url)) })
    .promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const { items } = await (await pdf.getPage(n)).getTextContent();
    const rows = new Map();
    for (const { str, transform } of items) {
      if (!str.trim()) continue;
      const y = Math.round(transform[5]);
      rows.set(y, [...(rows.get(y) ?? []), [transform[4], str]]);
    }
    pages.push(
      [...rows.keys()]
        .sort((a, b) => b - a)
        .map((y) =>
          rows
            .get(y)
            .sort((a, b) => a[0] - b[0])
            .map(([, str]) => str)
            .join(" "),
        ),
    );
  }
  return pages;
}

const wrong = [];
const names = readdirSync(keys).filter((name) => name.endsWith("-pdf.json"));
for (const name of names) {
  const key = JSON.parse(readFileSync(new URL(name, keys), "utf8"));
  const say = (what) => wrong.push(`${key.bill}: ${what}`);
  const pages = [];
  for (const file of key.files)
    pages.push(...(await pagesOf(new URL(`pages/${file}`, folder))));
  const all = pages.flat().join("\n");
  if (pages.length !== key.pages) say(`${pages.length} pages`);

  // The bill adds up by itself, so no check should give a point.
  const sections = {};
  for (const { section, qty, rate, amount } of key.lines) {
    if (qty * rate !== amount) say("a line does not multiply out");
    sections[section] = (sections[section] ?? 0) + amount;
  }
  for (const [section, sum] of Object.entries(key.subtotals))
    if (sections[section] && sections[section] !== sum)
      say(`${section} does not add up`);
  const { gross, net, receipts, advance_credited, balance } = key.totals;
  const total = Object.values(key.subtotals).reduce((a, b) => a + b, 0);
  if (total !== gross || net !== gross) say("the total does not add up");
  if (receipts.reduce((a, r) => a + r.amount, 0) !== advance_credited)
    say("the advances do not add up");
  if (net - advance_credited !== balance) say("the balance is wrong");
  if (!all.includes(rupees(gross))) say("the gross total is not printed");

  // Which lines of the key are printed, and on which page of this PDF.
  const printedOn = (line) =>
    pages.flatMap((rows, i) =>
      rows.some(
        (row) =>
          row.includes(line.item) &&
          row.endsWith(rupees(line.amount)) &&
          row.includes(`${line.date.slice(8)}-${line.date.slice(5, 7)}-`),
      )
        ? [i + 1]
        : [],
    );
  for (const line of key.lines) {
    const found = printedOn(line);
    if (line.page === null ? found.length > 0 : found[0] !== line.page)
      say(`line ${line.no} is on page ${found}, not ${line.page}`);
  }
  const absent = key.lines.filter((line) => line.page === null);
  const asked = key.ask[0]?.ask;
  const wanted = key.ask[0]?.pages;
  if (["missing", "every_page"].includes(asked) !== absent.length > 0)
    say(`${absent.length} lines are left out`);

  const labels = pages.map((rows) =>
    /Page (\d+) of (\d+)$/m.exec(rows.join("\n"))?.slice(1).map(Number),
  );
  const same = pages.flatMap((rows, i) =>
    pages.flatMap((other, j) =>
      j > i && rows.join() === other.join() ? [[i + 1, j + 1]] : [],
    ),
  );
  if ((asked === "same_page") !== same.length > 0) say("same pages");
  if (asked === "same_page" && `${same}` !== `${wanted}`)
    say(`the same pages are ${same}`);

  // A bill number of its own, not an interim one and not one that differs by a single character.
  const found = pages.map(
    (rows) => /(?<!Interim )Bill No: (\S+)/.exec(rows.join("\n"))?.[1],
  );
  const differs = (a, b) =>
    a.length !== b.length || [...a].filter((c, i) => c !== b[i]).length > 1;
  const numbers = found.filter(Boolean);
  const several = numbers.some((n) => differs(n, numbers[0]));
  // Page numbers that start again, after which comes another total.
  const restarts = labels.some((label, i) => i > 0 && label?.[0] === 1);
  if (key.others) {
    if (asked !== "two_bills") say("other bills, and no question");
    if (wanted.length !== key.others.length + 1) say("how many bills");
    const totals = [key.totals.gross, ...key.others.map((one) => one.gross)];
    wanted.forEach((group, i) => {
      if (!group.some((n) => pages[n - 1].join().includes(rupees(totals[i]))))
        say(`bill ${i + 1} does not print its total`);
    });
    if (!several && !restarts) say("nothing shows two bills");
  } else if (several) say(`bill numbers ${numbers}`);

  if (asked === "summary_bill" && /\bQty\b/.test(all)) say("has a Qty column");
  if (asked === "not_bill") {
    if (pages[wanted[0] - 1].join("\n").match(money))
      say("the page that is not a bill has money on it");
  }
  if (asked === "missing") {
    const { printedPage, afterPage } = key.ask[0];
    if (printedPage && labels.some((label) => label?.[0] === printedPage))
      say("the missing page number is printed");
    if (afterPage) {
      const rowsOn = (n) =>
        key.lines.filter((line) => line.page === n).map((line) => line.no);
      if (
        Math.min(...rowsOn(afterPage + 1)) - Math.max(...rowsOn(afterPage)) <
        6
      )
        say("the row numbers do not jump");
      if (labels.some(Boolean)) say("page numbers are printed");
    }
  }
  // What makes each look-alike look like a problem.
  const short = key.bill.replace(/-pdf$/, "");
  const has = {
    "look-interim-number": () => /Interim Bill No:/.test(pages[1].join("\n")),
    "look-misread-number": () => new Set(numbers).size === 2,
    "look-receipts": () =>
      new Set([...all.matchAll(/Receipt No: (\d+)/g)].map(([, n]) => n))
        .size === 3,
    "look-same-number": () => labels[1]?.[0] === labels[2]?.[0],
    "look-annexure": () => restarts,
    "look-annexure-unnumbered": () => restarts && !numbers.length,
    "look-no-rate": () => /\bQty\b/.test(all) && !/\bRate\b/.test(all),
    "look-front-summary": () => !/\bQty\b/.test(pages[0].join()),
    "look-order": () => !labels.some(Boolean) && !/^#/m.test(all),
    "look-same-days": () => key.lines[0].item === key.lines[6].item,
  }[short];
  if (has && !has()) say("does not come close to a problem");
  if (key.order) {
    // In the order that the app should arrive at, the page numbers or the row numbers go up.
    const firstRow = (rows) =>
      Number(rows.map((row) => /^(\d+) \d\d-/.exec(row)?.[1]).find(Boolean));
    const marks = key.order.map(
      (n) => labels[n - 1]?.[0] ?? firstRow(pages[n - 1]),
    );
    if (marks.some((mark, i) => i > 0 && !(mark > marks[i - 1])))
      say(`the order gives ${marks}`);
  }
  if (!all.match(money)) say("no money is printed");
}
if (wrong.length) {
  console.error(wrong.join("\n"));
  process.exit(1);
}
console.log(`${names.length} bills with page problems, and every key agrees.`);
