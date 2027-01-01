import { items } from "@bill-check/core/items";
import type { SavedRecord } from "@bill-check/core/record";
import { afterEach, describe, expect, test, vi } from "vitest";
import { readingCheck, wholePhoto } from "./made-up-check";
import { readSaved } from "./saved";
import { deleteCopy, hashOf, saveCopy, sendCounts } from "./saving";

// F7: what the phone sends to save and to delete, against a made-up server.

type Reply = { status?: number; body?: unknown } | "no answer";

/** What each route answers, and what it was sent. */
function server(routes: Record<string, Reply>) {
  const sent: { route: string; body: string; token: string | undefined }[] = [];
  const answers = {
    sessions: { body: { token: "made-up-token" } },
    records: { body: { status: "saved" } },
    ...routes,
  };
  vi.stubGlobal("fetch", async (address: string, init: RequestInit) => {
    const route = address.replace("/api/v1/", "");
    const headers = init.headers as Record<string, string>;
    sent.push({
      route,
      body: init.body as string,
      token: headers.Authorization,
    });
    const reply = (answers as Record<string, Reply>)[route]!;
    if (reply === "no answer") throw new TypeError("no signal");
    return Response.json(reply.body ?? {}, { status: reply.status ?? 200 });
  });
  return sent;
}
afterEach(() => vi.unstubAllGlobals());

async function onLeaving() {
  const opened = await readingCheck([wholePhoto("sheet1.jpg")]);
  await opened.check.read();
  await opened.check.openPaper("leaving");
  return opened;
}
type Opened = Awaited<ReturnType<typeof onLeaving>>;
const copyOf = (opened: Opened) => opened.state().reading!.bill.copy;
const save = (opened: Opened) => saveCopy(opened.check, items);

/** The server said no before it asked its database. */
const refusal = { status: 503, body: { error: { code: "BUSY" } } };
/** The database failed, perhaps after it had stored the copy. */
const saveFailed = { status: 502, body: { error: { code: "SAVE_FAILED" } } };

describe("save a copy", () => {
  test("S76.1 S76.3 S78.2 the answers are kept on the phone, and go with the copy", async () => {
    const sent = server({});
    const opened = await onLeaving();
    await opened.check.answerFeedback({ usefulness: 4, recommend: 9 });
    await opened.check.answerFeedback({ plan: "desk" });
    expect(sent).toEqual([]);
    const answered = { usefulness: 4, recommend: 9, plan: "desk" };
    expect(opened.state().reading!.bill).toMatchObject(answered);

    await opened.check.openPaper("save");
    expect(await save(opened)).toBe(true);
    const { code, state } = copyOf(opened)!;
    expect(state).toBe("saved");
    expect(sent.map(({ route }) => route)).toEqual(["sessions", "records"]);
    expect(sent[1]!.token).toBe("Bearer made-up-token");
    const record = JSON.parse(sent[1]!.body) as SavedRecord;
    expect(record).toMatchObject({
      code_hash: await hashOf(code),
      source: "photo",
      usefulness: 4,
      nps: 9,
      next_step: "ask_hospital",
    });
    // S78.3: the code itself stays on the phone.
    expect(sent.map(({ body }) => body).join()).not.toContain(code);
  });

  test("S77.6 S78.2 no answer: the copy counts as sent, and the same code is sent again", async () => {
    server({ records: "no answer" });
    const opened = await onLeaving();
    await opened.check.openPaper("save");
    expect(await save(opened)).toBe(false);
    const first = copyOf(opened)!;
    expect(first.state).toBe("sent");
    // A clear no to a later try says nothing about the first.
    server({ records: refusal });
    expect(await save(opened)).toBe(false);
    expect(copyOf(opened)).toEqual(first);
    server({ records: { body: { status: "already_saved" } } });
    expect(await save(opened)).toBe(true);
    expect(copyOf(opened)).toEqual({ code: first.code, state: "saved" });
  });

  test("S77.6 a clear no, or no session, means that nothing was stored", async () => {
    const opened = await onLeaving();
    await opened.check.openPaper("save");
    const noes: Record<string, Reply>[] = [
      { records: refusal },
      { sessions: "no answer" },
      { sessions: { status: 503, body: {} } },
    ];
    for (const routes of noes) {
      server(routes);
      expect(await save(opened)).toBe(false);
      expect(copyOf(opened)!.state).toBe("made");
    }
    server({ records: { body: { status: "?" } } });
    expect(await save(opened)).toBe(false);
    expect(copyOf(opened)!.state).toBe("sent");
  });

  test("S77.6 S83.2 a database that failed may have stored the copy", async () => {
    server({ records: saveFailed });
    const opened = await onLeaving();
    await opened.check.openPaper("save");
    expect(await save(opened)).toBe(false);
    expect(copyOf(opened)!.state).toBe("sent");
  });

  test("S71.2 the message of a code that could not be kept goes once it can", async () => {
    server({});
    const opened = await onLeaving();
    await opened.check.openPaper("save");
    const { update } = opened.store;
    opened.store.update = () => Promise.reject(new Error("full"));
    await save(opened);
    opened.store.update = update;
    expect(await save(opened)).toBe(true);
    expect(opened.state().problem).toBeNull();
  });

  test("S78.1 S83.2 a confirmed save shows its code, also if the phone cannot note it", async () => {
    const opened = await onLeaving();
    await opened.check.openPaper("save");
    const { update } = opened.store;
    server({});
    const answer = fetch;
    // The phone fills up while the copy is on its way.
    vi.stubGlobal("fetch", async (address: string, init: RequestInit) => {
      if (address.endsWith("/records"))
        opened.store.update = () => Promise.reject(new Error("full"));
      return answer(address, init);
    });
    expect(await save(opened)).toBe(true);
    expect(copyOf(opened)!.state).toBe("saved");
    expect(opened.state().problem).toEqual({ field: "failed" });
    opened.store.update = update;
    await opened.check.finish();
    expect(opened.tab.leaving()?.copy).toBe("saved");
  });

  test("S83.2 another tab that finishes does not say that no copy was kept", async () => {
    server({});
    const opened = await onLeaving();
    await opened.check.openPaper("save");
    await save(opened);
    await opened.check.heard("finished", 1);
    expect(opened.tab.leaving()?.copy).toBe("saved");
  });

  test("S78.2 nothing is sent if the code cannot be kept on the phone first", async () => {
    const sent = server({});
    const opened = await onLeaving();
    await opened.check.openPaper("save");
    opened.store.update = () => Promise.reject(new Error("full"));
    expect(await save(opened)).toBe(false);
    expect(sent).toEqual([]);
    expect(opened.state().problem).toEqual({ field: "failed" });
  });

  test("S78.5 S76.3 what was saved comes back after a reload, and a damaged code does not", async () => {
    server({});
    const opened = await onLeaving();
    await opened.check.answerFeedback({ ratings: { "a b": "wrong" } });
    await opened.check.openPaper("save");
    await save(opened);
    const { bill } = opened.state().reading!;
    const saved = {
      version: 3,
      screen: "save",
      answers: opened.state().answers,
      bill,
    };
    expect(readSaved(saved)).toMatchObject({ bill: { copy: bill.copy } });
    for (const damaged of [
      { copy: { code: "short", state: "saved" } },
      { copy: { code: bill.copy!.code, state: "maybe" } },
      { ratings: { "a b": "great" } },
      { usefulness: 0 },
      { recommend: 11 },
      { plan: "sue" },
    ])
      expect(
        readSaved({ ...saved, bill: { ...bill, ...damaged } }),
        JSON.stringify(damaged),
      ).toBeNull();
  });

  test("S83.2 finishing tells the next page what became of the copy", async () => {
    for (const [reply, copy] of [
      [{ body: { status: "saved" } }, "saved"],
      ["no answer", undefined],
      [refusal, undefined],
    ] as const) {
      server({ records: reply });
      const opened = await onLeaving();
      await opened.check.openPaper("save");
      await save(opened);
      await opened.check.finish();
      expect(opened.tab.leaving()?.copy).toBe(copy);
    }
  });

  test("S85.4 after a discard nothing is kept or sent", async () => {
    const sent = server({});
    const opened = await onLeaving();
    await opened.check.openPaper("save");
    const saving = save(opened);
    await opened.check.discard();
    expect(await saving).toBe(false);
    expect(sent.filter(({ route }) => route === "records")).toEqual([]);
  });
});

describe("after a newer version of the app", () => {
  test("S77.6 a part of the app that is gone is said, and not tried for ever", async () => {
    server({});
    const opened = await onLeaving();
    await opened.check.openPaper("save");
    vi.resetModules();
    vi.doMock("@bill-check/core/record", () => {
      throw new Error("the file is gone");
    });
    vi.stubGlobal("fetch", async () => new Response("", { status: 200 }));
    expect(await save(opened)).toBe(false);
    expect(opened.state().updated).toBe(true);
    vi.doUnmock("@bill-check/core/record");
  });
});

describe("delete a copy", () => {
  const code = "0123456789ABCDEFGHJKMNPQRS";

  test("S81.2 S81.3 S81.4 S81.5 only the hash of the code is sent, and what came of it is said", async () => {
    const sent = server({ "records/delete": { body: { deleted: true } } });
    expect(await deleteCopy(code.toLowerCase())).toBe("done");
    expect(JSON.parse(sent[1]!.body)).toEqual({
      codeHash: await hashOf(code),
    });
    server({ "records/delete": { body: { deleted: false } } });
    expect(await deleteCopy(code)).toBe("wrong");
    expect(await deleteCopy("not a code")).toBe("wrong");
    server({ "records/delete": "no answer" });
    expect(await deleteCopy(code)).toBe("unreachable");
    server({ "records/delete": refusal });
    expect(await deleteCopy(code)).toBe("unreachable");
  });

  test("S83.1 a copy that was deleted is no longer said to stay", async () => {
    server({});
    const opened = await onLeaving();
    await opened.check.openPaper("save");
    await save(opened);
    await opened.check.forgetCopy(code);
    expect(copyOf(opened)).toBeDefined();
    await opened.check.forgetCopy(copyOf(opened)!.code);
    // S78.5: noted as deleted, so that no second copy is offered for this check.
    expect(copyOf(opened)!.state).toBe("deleted");
  });
});

test("S84.4 counts refused for an old session are sent once more, with a new one", async () => {
  const sent = server({
    events: { status: 401, body: { error: { code: "BAD_TOKEN" } } },
  });
  await sendCounts("old-token", "report", { report_opened: 1 });
  // Once more and no further, although the new session is refused too.
  expect(sent.map(({ route, token }) => [route, token])).toEqual([
    ["events", "Bearer old-token"],
    ["sessions", undefined],
    ["events", "Bearer made-up-token"],
  ]);
  const others = server({ events: refusal });
  await sendCounts("old-token", "report", { report_opened: 1 });
  expect(others).toHaveLength(1);
});
