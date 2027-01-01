import { afterEach, describe, expect, test, vi } from "vitest";
import { readingCheck, rowsOf, wholePhoto } from "./made-up-check";

// F7 S84: when the phone sends its anonymous counts. The setting is off, so these tests switch them on themselves.

function server(answer: () => Response = () => Response.json({})) {
  const sent: { route: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", async (address: string, init: RequestInit) => {
    const route = address.replace("/api/v1/", "");
    sent.push({ route, body: JSON.parse(init.body as string) });
    if (route === "sessions") return Response.json({ token: "made-up" });
    return answer();
  });
  return sent;
}
afterEach(() => vi.unstubAllGlobals());

/** Long enough for anything that would still be sent. */
const settled = () => new Promise((done) => setTimeout(done, 100));

const stagesIn = (sent: ReturnType<typeof server>) =>
  sent.filter(({ route }) => route === "events").map(({ body }) => body.stage);

async function toReport(countsOn?: boolean) {
  const opened = await readingCheck(
    [wholePhoto("sheet1.jpg")],
    {},
    undefined,
    countsOn,
  );
  await opened.check.read();
  await opened.check.openPaper("report");
  await opened.check.openPaper("papers");
  await opened.check.openPaper("report");
  await opened.check.noteDownload();
  return opened;
}

describe("S84 count without names", () => {
  test("S84.1 with the setting as it is, nothing is sent", async () => {
    const sent = server();
    const opened = await toReport();
    expect(sent).toEqual([]);
    expect(opened.state().reading!.bill.counted).toBeUndefined();
  });

  test("S84.2 switched on: each stage once, also after a reload", async () => {
    const sent = server();
    const opened = await toReport(true);
    await vi.waitFor(() =>
      expect(stagesIn(sent)).toEqual(["read", "looked_again", "report"]),
    );
    const again = opened.openTab();
    await again.check.start();
    await again.check.openPaper("report");
    await again.check.noteDownload();
    expect(stagesIn(sent)).toHaveLength(3);
  });

  test("S84.2 'Stop and see what we have' is counted too", async () => {
    const sent = server();
    const opened = await readingCheck(
      [wholePhoto("a.jpg"), wholePhoto("b.jpg")],
      {
        sees: (_, picture) =>
          picture.includes("b.jpg") ? "hang" : rowsOf(picture),
      },
      undefined,
      true,
    );
    void opened.check.read();
    await vi.waitFor(() =>
      expect(opened.state().reading?.now).toMatchObject({ page: 2 }),
    );
    await opened.check.stopReading();
    await settled();
    expect(stagesIn(sent)).toEqual(["read", "looked_again"]);
  });

  test("S84.2 the second look is not counted while a page question is open", async () => {
    const sent = server();
    // Two photos with the same rows are asked about before any second look.
    const opened = await readingCheck(
      [wholePhoto("same-1.jpg"), wholePhoto("same-2.jpg")],
      {},
      undefined,
      true,
    );
    await opened.check.read();
    expect(opened.state().screen).toBe("page_question");
    await settled();
    expect(stagesIn(sent)).toEqual(["read"]);
  });

  test("S84.2 counting keeps the screen that the family went to", async () => {
    server();
    const opened = await readingCheck(
      [wholePhoto("sheet1.jpg")],
      {},
      undefined,
      true,
    );
    await opened.check.read();
    await opened.check.openPaper("papers");
    const back = opened.check.leavePapers();
    await opened.check.noteDownload();
    await back;
    await settled();
    const again = opened.openTab();
    await again.check.start();
    expect(again.state().screen).toBe(opened.state().screen);
    expect(again.state().reading!.bill.counted).toContain("report");
  });

  test("S84.4 a count that fails changes nothing for the family", async () => {
    const sent = server(() => Response.json({}, { status: 503 }));
    const opened = await toReport(true);
    await vi.waitFor(() => expect(stagesIn(sent)).toHaveLength(3));
    expect(opened.state().screen).toBe("report");
    expect(opened.state().problem).toBeNull();
  });
});
