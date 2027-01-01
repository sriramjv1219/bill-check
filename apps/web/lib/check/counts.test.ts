import { afterEach, describe, expect, test, vi } from "vitest";
import { readingCheck, wholePhoto } from "./made-up-check";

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

  test("S84.4 a count that fails changes nothing for the family", async () => {
    const sent = server(() => Response.json({}, { status: 503 }));
    const opened = await toReport(true);
    await vi.waitFor(() => expect(stagesIn(sent)).toHaveLength(3));
    expect(opened.state().screen).toBe("report");
    expect(opened.state().problem).toBeNull();
  });
});
