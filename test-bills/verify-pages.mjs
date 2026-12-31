// Checks the keys of the F4 bills against what their PDFs print. It shares no code with pages.mjs or the app, so a
// mistake in one shows up here. Run:  node test-bills/verify-pages.mjs
import { readdirSync, readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const folder = new URL("./", import.meta.url);
const keys = new URL("page-answers/", folder);
const money = /\d[\d,]*\.\d\d/g;
const paise = (text) => Math.round(Number(text.replaceAll(",", "")) * 100);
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
  const pages = await pagesOf(new URL(`pages/${key.files[0]}`, folder));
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
  const absent = key.lines.filter((line) => !printedOn(line).length);
  const asked = key.ask[0]?.ask;
  const leftOut = ["missing", "every_page"].includes(asked);
  if (leftOut !== absent.length > 0)
    say(
      `${absent.length} lines of the key are not printed: ${JSON.stringify(absent[0])}`,
    );

  const numbers = pages.map((rows) =>
    /Page (\d+)(?: of (\d+))?$/m.exec(rows.join("\n"))?.slice(1).map(Number),
  );
  const same = pages.flatMap((rows, i) =>
    pages.flatMap((other, j) =>
      j > i && rows.join() === other.join() ? [[i + 1, j + 1]] : [],
    ),
  );
  if ((asked === "same_page") !== same.length > 0) say("same pages");
  const bills = new Set(
    [...all.matchAll(/(?<!Interim )Bill No: (\S+)/g)].map(([, n]) => n),
  );
  if ((asked === "two_bills") !== bills.size > 1) say("bill numbers");
  if (asked === "summary_bill" && /\bQty\b/.test(all)) say("has a Qty column");
  if (asked === "not_bill") {
    const page = pages[key.ask[0].pages[0] - 1].join("\n");
    if (page.match(money)) say("the page that is not a bill has money on it");
  }
  if (asked === "missing" && key.ask[0].printedPage) {
    if (numbers.some((n) => n?.[0] === key.ask[0].printedPage))
      say("the missing page number is printed");
  }
  if (key.order) {
    // In the order that the app should arrive at, the page numbers or the row numbers go up.
    const firstRow = (rows) =>
      Number(rows.map((row) => /^(\d+) \d\d-/.exec(row)?.[1]).find(Boolean));
    const marks = key.order.map(
      (n) => numbers[n - 1]?.[0] ?? firstRow(pages[n - 1]),
    );
    if (marks.some((mark, i) => i > 0 && !(mark > marks[i - 1])))
      say(`the order gives ${marks}`);
  }
  const shown = all.match(money)?.map(paise) ?? [];
  if (!shown.length) say("no money is printed");
}
if (wrong.length) {
  console.error(wrong.join("\n"));
  process.exit(1);
}
console.log(`${names.length} bills with page problems, and every key agrees.`);
