// Makes the made-up bills for the page problems of F4: in test-bills/pages/, with their keys in page-answers/.
// Every name, hospital and price is invented. The bills have no error, so no check should give a point on them.
// Chrome draws them, so this needs nothing that the app does not have already. Run:  node test-bills/pages.mjs
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const folder = new URL("./", import.meta.url);
const files = new URL("pages/", folder);
const keys = new URL("page-answers/", folder);

const hospital = "Silver Birch Hospital";
const day = (start, plus) => {
  const date = new Date(`${start}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + plus);
  return date.toISOString().slice(0, 10);
};
const printed = (date) =>
  `${date.slice(8)}-${date.slice(5, 7)}-${date.slice(2, 4)}`;
const long = (date) =>
  `${date.slice(8)}-${date.slice(5, 7)}-${date.slice(0, 4)}`;
const rupees = (paise) =>
  (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 });

const doctors = [
  ["Consultant Visit - Dr. Rao", 90000],
  ["Consultant Visit - Dr. Iyer", 110000],
];
const tests = [
  ["Complete Blood Count", 45000],
  ["Serum Creatinine", 32000],
  ["Liver Function Test", 88000],
  ["Chest X-Ray", 60000],
  ["Blood Sugar Fasting", 18000],
  ["Urine Routine", 22000],
  ["Electrolytes Panel", 76000],
  ["Lipid Profile", 82000],
  ["C Reactive Protein", 71000],
  ["ECG", 35000],
  ["Prothrombin Time", 54000],
  ["Blood Urea", 26000],
];
const drugs = [
  ["Tab Paracetamol 650", 300],
  ["Inj Ceftriaxone 1g", 9500],
  ["Inj Pantoprazole 40mg", 6200],
  ["Tab Metformin 500", 250],
  ["Inj Ondansetron 4mg", 2400],
  ["Tab Amlodipine 5", 450],
  ["IV Normal Saline 500ml", 7800],
  ["Syp Lactulose 100ml", 14500],
];
const consumables = [
  ["Syringe 5ml", 1200],
  ["IV Cannula 20G", 14000],
  ["Examination Gloves", 900],
  ["IV Infusion Set", 16500],
  ["Cotton Roll", 8500],
  ["Surgical Tape", 4200],
  ["Alcohol Swab", 300],
];

/** The lines of a made-up stay, section by section, with their row numbers. */
function stay(admitted, nights, offset = 0) {
  const lines = [];
  const add = (section, item, qty, rate, from, to = from) =>
    lines.push({
      section,
      item,
      qty,
      rate,
      amount: qty * rate,
      date: from,
      end_date: to,
      mrp: null,
    });
  const left = day(admitted, nights - 1);
  const rooms = "Room charges";
  add(rooms, "Private Ward Bed", nights, 450000, admitted, left);
  const nursing = "Nursing and daily care";
  add(nursing, "Nursing Charge per day", nights, 85000, admitted, left);
  add(nursing, "Diet Charge per day", nights, 48000, admitted, left);
  const each = (count, from, make) => {
    for (let d = 0; d < nights; d++)
      for (let i = 0; i < count; i++)
        make(
          from[(d * count + i + offset) % from.length],
          day(admitted, d),
          d,
          i,
        );
  };
  each(1, doctors, ([name, rate], on) =>
    add("Professional fees", name, 1, rate, on),
  );
  each(2, tests, ([name, rate], on) =>
    add("Investigations", name, 1, rate, on),
  );
  each(4, drugs, ([name, rate], on, d, i) =>
    add("Pharmacy", name, 1 + ((d + i) % 4), rate, on),
  );
  each(3, consumables, ([name, rate], on, d, i) =>
    add("Consumables", name, 1 + ((d + 2 * i) % 3), rate, on),
  );
  lines.forEach((line, i) => (line.no = i + 1));
  return lines;
}

const sum = (list) => list.reduce((total, { amount }) => total + amount, 0);

/** A bill and how its lines lie on its pages. "breaks" are how many lines stand on each page. */
function makeBill(options) {
  const {
    number = "SB/4101",
    admitted = "2026-03-02",
    nights = 5,
    breaks,
    pageNumbers = "of",
    serials = true,
    rates = true,
    interim,
    summaryOnly,
    frontSummary,
    listed,
    numberOnEveryPage,
    offset,
    quantities = true,
  } = options;
  const lines = listed ?? stay(admitted, nights, offset);
  const sections = [...new Set(lines.map(({ section }) => section))];
  const subtotals = Object.fromEntries(
    sections.map((name) => [
      name,
      sum(lines.filter(({ section }) => section === name)),
    ]),
  );
  const gross = sum(lines);
  // A tenth and two tenths of the bill, in whole hundreds of rupees.
  const share = (tenths) => Math.round((gross * tenths) / 100000) * 10000;
  // As on the other made-up bills: "R" and at least three digits, or the app does not take it for a receipt.
  const receipt = `R${(number ?? "9999").replace(/\D/g, "")}`;
  const receipts = [
    { no: `${receipt}1`, date: admitted, amount: share(1) },
    { no: `${receipt}2`, date: day(admitted, 1), amount: share(2) },
  ];
  const credited = sum(receipts);
  const facts = {
    number,
    interim,
    admitted,
    discharged: day(admitted, nights),
    nights,
    lines,
    subtotals,
    totals: {
      gross,
      net: gross,
      receipts,
      advance_credited: credited,
      balance: gross - credited,
    },
  };
  const pages = [];
  const sizes = summaryOnly ? [0] : (breaks ?? [lines.length]);
  let at = 0;
  for (const size of sizes) {
    pages.push({
      lines: lines.slice(at, at + size),
      facts,
      serials,
      rates,
      quantities,
    });
    at += size;
  }
  if (at !== (summaryOnly ? 0 : lines.length))
    throw new Error("breaks do not add up");
  pages[0].header = true;
  pages.at(-1).summary = true;
  if (frontSummary)
    pages.unshift({
      lines: [],
      facts,
      serials,
      rates,
      summary: true,
      title: "BILL SUMMARY SHEET",
    });
  if (numberOnEveryPage) for (const page of pages.slice(1)) page.again = true;
  pages.forEach((page, i) => {
    page.summaryOnly = summaryOnly;
    page.number =
      pageNumbers === "of"
        ? `Page ${i + 1} of ${pages.length}`
        : pageNumbers === "bare"
          ? `Page ${i + 1}`
          : null;
  });
  return { ...facts, pages };
}

const columns = { no: 48, date: 80, item: 200, qty: 520, rate: 620, amt: 746 };
const text = (x, y, value, { right, bold, size = 12 } = {}) =>
  `<div style="position:absolute;top:${y}px;${right ? `right:${794 - x}px` : `left:${x}px`};font-size:${size}px;font-weight:${bold ? 700 : 400}">${value}</div>`;
const rule = (y) =>
  `<div style="position:absolute;top:${y}px;left:48px;width:698px;border-top:1px solid #123a63"></div>`;

function pageHtml(page) {
  if (page.html) return page.html;
  const { facts, lines, serials, rates, quantities = true } = page;
  const out = [];
  out.push(
    text(48, 40, page.title ?? hospital, { bold: true, size: 22 }),
    text(
      48,
      1090,
      "SYNTHETIC TEST SAMPLE. NOT A REAL BILL. All names and prices are invented.",
      { size: 9 },
    ),
  );
  // In one piece: with wider gaps the app no longer takes it for a page number.
  if (page.number)
    out.push(text(746, 1070, page.number, { right: true, size: 16 }));
  let y = 84;
  if (page.header) {
    const rows = [
      [
        "Patient: Test Person",
        facts.number ? `Bill No: ${facts.number}` : "Payment: Self",
      ],
      ["UHID: TEST00417", "Bill Type: Final"],
      [
        `Admitted: ${long(facts.admitted)}`,
        `Discharged: ${long(facts.discharged)}`,
      ],
    ];
    for (const [a, b] of rows) {
      out.push(text(48, y, a), text(430, y, b));
      y += 19;
    }
    y += 10;
  }
  // A later page that says its bill number again, or another number of its own.
  if (page.again) {
    out.push(text(430, y, `Bill No: ${page.billNumber ?? facts.number}`));
    if (facts.interim)
      out.push(text(48, y, `Interim Bill No: ${facts.interim}`));
    y += 24;
  }
  if (page.note) {
    out.push(text(48, y, page.note));
    y += 24;
  }
  out.push(rule(y));
  y += 8;
  if (lines.length) {
    if (serials) out.push(text(columns.no, y, "#", { bold: true }));
    out.push(
      text(columns.date, y, "Date", { bold: true }),
      text(columns.item, y, "Particulars", { bold: true }),
      text(columns.amt, y, "Amount", { bold: true, right: true }),
    );
    if (quantities)
      out.push(text(columns.qty, y, "Qty", { bold: true, right: true }));
    if (rates)
      out.push(text(columns.rate, y, "Rate", { bold: true, right: true }));
    y += 18;
    out.push(rule(y));
    y += 8;
  }
  let section = null;
  for (const line of lines) {
    const all = facts.lines.filter((one) => one.section === line.section);
    if (line.section !== section) {
      section = line.section;
      // A heading stands where its section begins. A section that goes on has none on the next page.
      if (line === all[0]) {
        out.push(text(48, y, section.toUpperCase(), { bold: true }));
        y += 19;
      }
    }
    const dates =
      line.date === line.end_date
        ? printed(line.date)
        : `${printed(line.date)} to ${printed(line.end_date)}`;
    if (serials) out.push(text(columns.no, y, line.no));
    out.push(
      text(columns.date, y, dates),
      text(columns.item, y, line.item),
      text(columns.amt, y, rupees(line.amount), { right: true }),
    );
    if (quantities) out.push(text(columns.qty, y, line.qty, { right: true }));
    if (rates)
      out.push(text(columns.rate, y, rupees(line.rate), { right: true }));
    y += 19;
    if (line === all.at(-1)) {
      out.push(
        text(columns.rate, y, `Sub Total - ${section}`, {
          bold: true,
          right: true,
        }),
        text(columns.amt, y, rupees(facts.subtotals[section]), {
          bold: true,
          right: true,
        }),
      );
      y += 24;
    }
  }
  if (page.summary) {
    const pair = (a, b, bold) => {
      out.push(text(340, y, a, { bold }), text(746, y, b, { right: true }));
      y += 19;
    };
    y += 8;
    pair("BILL SUMMARY", "", true);
    for (const [name, value] of Object.entries(facts.subtotals))
      pair(name, rupees(value));
    const { gross, net, receipts, advance_credited, balance } = facts.totals;
    pair("Gross Total", rupees(gross), true);
    pair("Net Amount", rupees(net), true);
    y += 8;
    pair("ADVANCE RECEIPTS", "", true);
    for (const { no, date, amount } of receipts)
      pair(`${no}  ${long(date)}`, rupees(amount));
    pair("Less: Advance Paid", rupees(advance_credited));
    pair(
      balance >= 0 ? "Balance Due" : "Refund Due",
      rupees(Math.abs(balance)),
      true,
    );
  }
  if (y > 1080)
    throw new Error(
      `a page is too long: ${y}, ${lines.length} lines, header ${page.header}, summary ${page.summary}`,
    );
  return out.join("");
}

/** A page of the same bundle that charges nothing. */
const prescription = {
  lines: [],
  html: [
    text(48, 40, "Silver Birch Hospital", { bold: true, size: 22 }),
    text(48, 90, "Discharge advice and prescription", {
      bold: true,
      size: 15,
    }),
    ...[
      "Take the medicines after food and drink plenty of water.",
      "Tab Paracetamol one tablet when there is fever.",
      "Tab Metformin one tablet in the morning and one at night.",
      "Syp Lactulose two spoons at bed time if needed.",
      "Walk for half an hour every day and avoid heavy work.",
      "Come back to the outpatient clinic after one week.",
      "Call the hospital at once if there is pain in the chest.",
    ].map((line, i) => text(48, 140 + 26 * i, line, { size: 14 })),
  ].join(""),
};

const three = () => makeBill({ breaks: [20, 20, 13] });
const pick = (bill, ...numbers) => numbers.map((n) => bill.pages[n - 1]);
const other = (number, admitted, more = {}) =>
  makeBill({ number, admitted, nights: 1, ...more });
/** Two pages, with a new section at the top of the second. */
const two = (more) =>
  makeBill({ nights: 4, breaks: [15, 28], pageNumbers: null, ...more });

/**
 * Each bill: what it is, its pages in the order in which they are added, and what F4 has to say about it. "ask" names
 * the questions, by the pages as they are added. "order" is the order that the app arrives at on its own.
 */
function cases() {
  const all = {};
  const add = (name, about, pages, bill, expect = {}) =>
    (all[name] = { about, pages, bill, ask: [], ...expect });
  let b = three();
  add("complete", "three pages, all here", b.pages, b);
  b = three();
  add("missing-numbered", "page 2 of 3 is left out", pick(b, 1, 3), b, {
    ask: [{ ask: "missing", printedPage: 2, pages: [] }],
  });
  b = makeBill({ breaks: [20, 20, 13], pageNumbers: null });
  add("missing-rows", "page 2 is left out, row numbers", pick(b, 1, 3), b, {
    ask: [{ ask: "missing", afterPage: 1, pages: [] }],
  });
  b = makeBill({
    breaks: [20, 20, 13],
    pageNumbers: null,
    serials: false,
  });
  add(
    "missing-silent",
    "page 2 is left out, nothing shows it",
    pick(b, 1, 3),
    b,
    {
      ask: [{ ask: "every_page", pages: [] }],
      apart: true,
    },
  );
  b = three();
  add("repeated", "page 2 is here twice", pick(b, 1, 2, 2, 3), b, {
    ask: [{ ask: "same_page", pages: [2, 3] }],
  });
  b = three();
  add("order-numbered", "pages 3, 1, 2", pick(b, 3, 1, 2), b, {
    order: [2, 3, 1],
  });
  b = makeBill({ breaks: [20, 20, 13], pageNumbers: null });
  add("order-rows", "no page numbers, pages 2, 3, 1", pick(b, 2, 3, 1), b, {
    order: [3, 1, 2],
  });
  b = two({ serials: false });
  add("order-unknown", "nothing shows the order", pick(b, 2, 1), b, {
    ask: [{ ask: "order", pages: [1, 2] }],
  });
  b = two({ serials: false });
  add("look-order", "no numbers at all, in order", b.pages, b);
  let first = three();
  let second = other("SB/7730", "2026-05-11", { offset: 1 });
  add(
    "two-bills",
    "two bills in one upload",
    [...first.pages, ...second.pages],
    first,
    {
      ask: [{ ask: "two_bills", pages: [[1, 2, 3], [4]] }],
      others: [second],
    },
  );
  // No bill numbers: only the page numbers, which start again, and the two totals show it.
  first = three();
  for (const page of first.pages) page.facts.number = null;
  second = other(null, "2026-05-11", { offset: 1 });
  add(
    "two-bills-restart",
    "two bills without numbers",
    [...first.pages, ...second.pages],
    first,
    {
      ask: [{ ask: "two_bills", pages: [[1, 2, 3], [4]] }],
      others: [second],
    },
  );
  first = other("SB/4101", "2026-03-02");
  second = other("SB/7730", "2026-05-11", { offset: 1 });
  const third = other("KD/9915", "2026-07-20", { offset: 3 });
  add(
    "three-bills",
    "three bills in one upload",
    [...first.pages, ...second.pages, ...third.pages],
    first,
    {
      ask: [{ ask: "two_bills", pages: [[1], [2], [3]] }],
      others: [second, third],
    },
  );
  b = makeBill({ summaryOnly: true });
  add("summary", "a summary bill", b.pages, b, {
    ask: [{ ask: "summary_bill", pages: [] }],
  });
  b = three();
  add(
    "not-a-bill",
    "a prescription after the bill",
    [...b.pages, prescription],
    b,
    {
      ask: [{ ask: "not_bill", pages: [4] }],
    },
  );
  // Bills that look like a problem and are none.
  b = makeBill({
    breaks: [20, 20, 13],
    interim: "SB/I-0032",
    numberOnEveryPage: true,
  });
  add("look-interim-number", "an interim and a final number", b.pages, b);
  // One character off, as a reader can get it wrong.
  b = makeBill({ breaks: [20, 20, 13], numberOnEveryPage: true });
  b.pages[1].billNumber = "SB/4107";
  add("look-misread-number", "a number that differs by one", b.pages, b);
  b = makeBill({ breaks: [20, 20, 13], numberOnEveryPage: true });
  b.pages.forEach((page, i) => (page.note = `Receipt No: ${55821 + i * 137}`));
  add("look-receipts", "a receipt number on every page", b.pages, b);
  b = three();
  b.pages[2].number = "Page 2 of 3";
  add("look-same-number", "two pages print one number", b.pages, b);
  b = makeBill({ breaks: [20, 20, 13], rates: false });
  add("look-no-rate", "items with quantities and no rates", b.pages, b);
  // Names and amounts only. Not every name is the name of a section, so it is no summary bill.
  b = makeBill({ quantities: false, rates: false, breaks: [20, 20, 13] });
  add("look-names-amounts", "names and amounts, no quantities", b.pages, b);
  // Each section counts its rows from 1.
  b = makeBill({ breaks: [20, 20, 13], pageNumbers: null });
  for (const [i, line] of b.lines.entries())
    line.no =
      i - b.lines.findIndex(({ section }) => section === line.section) + 1;
  add(
    "look-section-numbers",
    "row numbers start again in each section",
    b.pages,
    b,
  );
  b = makeBill({
    nights: 4,
    breaks: [15, 28],
    frontSummary: true,
    serials: false,
    pageNumbers: null,
  });
  add("look-front-summary", "a summary sheet before the items", b.pages, b);
  const sheet = makeBill({ summaryOnly: true, nights: 4 });
  b = two({ pageNumbers: "of" });
  add(
    "look-annexure",
    "page numbers start again after a summary sheet",
    [...sheet.pages, ...b.pages],
    b,
  );
  const bare = makeBill({ summaryOnly: true, nights: 4 });
  b = two({ pageNumbers: "of" });
  for (const page of [...bare.pages, ...b.pages]) page.facts.number = null;
  add(
    "look-annexure-unnumbered",
    "the same, with no bill number",
    [...bare.pages, ...b.pages],
    b,
  );
  // Two days with the same services, each on a page of its own.
  const service = (no, date) =>
    [
      ["Consultant Visit - Dr. Rao", 90000],
      ["Complete Blood Count", 45000],
      ["Serum Creatinine", 32000],
      ["Blood Sugar Fasting", 18000],
      ["ECG", 35000],
      ["Chest X-Ray", 60000],
    ].map(([item, rate], i) => ({
      section: "Daily services",
      item,
      qty: 1,
      rate,
      amount: rate,
      date,
      end_date: date,
      mrp: null,
      no: no + i,
    }));
  b = makeBill({
    nights: 2,
    listed: [...service(1, "2026-03-02"), ...service(7, "2026-03-03")],
    breaks: [6, 6],
  });
  add("look-same-days", "two days with the same services", b.pages, b);
  return all;
}

const sheetOf = (body) =>
  `<div style="position:relative;width:794px;height:1123px;background:#fff;color:#111;font-family:Helvetica,Arial,sans-serif;font-variant-ligatures:none;white-space:nowrap;overflow:hidden">${body}</div>`;

async function main() {
  for (const url of [files, keys]) {
    rmSync(url, { recursive: true, force: true });
    mkdirSync(url, { recursive: true });
  }
  const browser = await chromium.launch({ channel: "chrome" });
  const paper = await browser.newPage();
  const table = await browser.newPage({
    viewport: { width: 900, height: 1230 },
    deviceScaleFactor: 1.6,
  });
  /** A page as a phone would take it: a little turned, on a table, not quite sharp. */
  const photo = async (body, at) => {
    await paper.setViewportSize({ width: 794, height: 1123 });
    await paper.setContent(`<body style="margin:0">${sheetOf(body)}</body>`);
    const flat = await paper.screenshot({ scale: "css" });
    const turn = [0.7, -0.9, 0.4, -0.5, 1.0, -0.3][at % 6];
    await table.setContent(
      `<body style="margin:0;background:#5c4a3a;display:grid;place-items:center;height:1230px">
      <img src="data:image/png;base64,${flat.toString("base64")}" style="width:860px;transform:rotate(${turn}deg);filter:blur(0.3px) brightness(${0.96 + (at % 3) * 0.02})">`,
    );
    await table.locator("img").evaluate((img) => img.decode());
    return table.screenshot({ type: "jpeg", quality: 70 });
  };
  try {
    for (const [name, one] of Object.entries(cases())) {
      const { about, pages, bill, apart, others, ...expected } = one;
      const summaryOnly = pages.every(({ lines }) => !lines.length);
      const key = {
        synthetic: true,
        about,
        header: {
          hospital,
          admitted: bill.admitted,
          discharged: bill.discharged,
          nights: bill.nights,
          mrp_printed: false,
        },
        // On which of these pages each line is printed. Null: its page is left out.
        lines: summaryOnly
          ? []
          : bill.lines.map((line) => ({
              ...line,
              page:
                pages.findIndex((page) => page.lines.includes(line)) + 1 ||
                null,
            })),
        subtotals: bill.subtotals,
        totals: bill.totals,
        ...expected,
        ...(others && {
          others: others.map((one) => ({
            number: one.number,
            admitted: one.admitted,
            gross: one.totals.gross,
          })),
        }),
        expected_findings: [],
      };
      const save = (bill, kind, made) =>
        writeFileSync(
          new URL(`${bill}.json`, keys),
          `${JSON.stringify({ bill, kind, files: made, pages: pages.length, ...key }, null, 2)}\n`,
        );
      // One PDF holds the pages in the order in which they are added.
      const pdf = async (file, sheets) => {
        await paper.setContent(
          `<style>@page{size:794px 1123px;margin:0}body{margin:0}body>div{break-after:page}</style>${sheets.map((page) => sheetOf(pageHtml(page))).join("")}`,
        );
        writeFileSync(
          new URL(file, files),
          await paper.pdf({ preferCSSPageSize: true }),
        );
        return file;
      };
      const made = apart ? [] : [await pdf(`${name}.pdf`, pages)];
      if (apart)
        for (const [at, page] of pages.entries())
          made.push(await pdf(`${name}-${at + 1}.pdf`, [page]));
      save(`${name}-pdf`, "pdf", made);
      const shots = [];
      for (const [at, page] of pages.entries()) {
        const file = `${name}-page-${at + 1}.jpg`;
        // The same page twice is two photos, not one file twice.
        writeFileSync(new URL(file, files), await photo(pageHtml(page), at));
        shots.push(file);
      }
      save(`${name}-photo`, "good-photo", shots);
    }
  } finally {
    await browser.close();
  }
}

await main();
