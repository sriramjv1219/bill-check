import { expect, openMoment, stored, test } from "./support";

// The made-up page is saved with the test tools, to look at the storage alone.
const page1 = { name: "made-up bill page 1.pdf", text: "Made-up Ward Charges" };

test.beforeEach(async ({ page }) => {
  await openMoment(page, "passed");
  await page.waitForFunction(() => window.testTools);
  await page.evaluate(async ({ name, text }) => {
    const bytes = new Uint8Array(300_000);
    for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 7) % 256;
    bytes.set(new TextEncoder().encode(text), 1000);
    await window.testTools!.vault.addFile(
      {
        name,
        type: "application/pdf",
        pages: 1,
        password: false,
        small: new TextEncoder().encode(`${text} in small`),
      },
      bytes,
    );
  }, page1);
});

test("S6.3 a saved page and its file name cannot be read", async ({ page }) => {
  const all = await stored(page);
  expect(all["bill-check files"]).toHaveLength(1);
  expect(all["bill-check pages"]).toHaveLength(1);
  const text = JSON.stringify(all);
  expect(text.length).toBeGreaterThan(300_000);
  for (const word of [
    page1.name,
    "made-up",
    page1.text,
    "application/pdf",
    "passed",
  ])
    expect(text).not.toContain(word);
});

test("S6.4 S7.2 answers and page open again after a reload in the same tab, byte for byte", async ({
  page,
}) => {
  await page.reload();
  await page.waitForFunction(() => window.testTools);
  const result = await page.evaluate(async (text) => {
    const { vault } = window.testTools!;
    const [saved] = await vault.files();
    const bytes = await vault.original(saved!.place);
    const expected = new Uint8Array(300_000);
    for (let i = 0; i < expected.length; i++) expected[i] = (i * 7) % 256;
    expected.set(new TextEncoder().encode(text), 1000);
    return {
      answers: await vault.open(),
      name: saved!.name,
      type: saved!.type,
      length: bytes.length,
      different: expected.findIndex((byte, i) => byte !== bytes[i]),
    };
  }, page1.text);
  expect(result).toEqual({
    answers: {
      version: 2,
      bill: null,
      screen: "moment",
      answers: {
        relationship: "passed",
        guardian: false,
        agreement: true,
        moment: null,
      },
    },
    name: page1.name,
    type: "application/pdf",
    length: 300_000,
    different: -1,
  });
});

test("S6.5 another tab cannot open the saved check", async ({ context }) => {
  const other = await context.newPage();
  await other.goto("/check");
  await other.waitForFunction(() => window.testTools);
  // The locked data is there, but this tab has no key.
  expect((await stored(other))["bill-check checks"]).toHaveLength(1);
  expect(await other.evaluate(() => sessionStorage.length)).toBe(0);
  const result = await other.evaluate(async () => {
    const { vault } = window.testTools!;
    const pages = await vault.files().catch((error) => String(error));
    return { answers: await vault.open(), pages };
  });
  expect(result).toEqual({ answers: null, pages: "Error" });
});
