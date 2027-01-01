import type {
  DeleteReply,
  ErrorCode,
  ErrorReply,
  Items,
  SaveReply,
} from "@bill-check/core";
import type { CountStage, Counts } from "@bill-check/core/record-counts";
import { codeFrom, codeLength, toCode } from "@bill-check/core/record-code";
import { siteCookies } from "@/lib/readers/site-cookies";
import type { Check } from "./check";
import { siteAnswers } from "./updated";

// F7: saving a copy without names, deleting it, and the anonymous counts. These are the only requests this makes. A
// copy is sent only if the family pressed "Save a copy" or "Delete", and counts only if they are switched on.

const limit = 15_000;

/** What the server says before it asks its database. Nothing was stored or deleted then. */
const saidBefore: ErrorCode[] = [
  "BAD_REQUEST",
  "BAD_TOKEN",
  "BUSY",
  "PAGE_TOO_LARGE",
];

/** The server said no in one of those ways. Any other failure leaves open what happened. */
class Refused extends Error {
  constructor(readonly code: ErrorCode) {
    super();
  }
}

async function send(route: string, body: unknown, token?: string) {
  const response = await fetch(`/api/v1/${route}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(limit),
    credentials: siteCookies,
  });
  const reply = (await response.json()) as unknown;
  if (!response.ok) {
    const code = (reply as Partial<ErrorReply> | null)?.error?.code;
    throw code && saidBefore.includes(code) ? new Refused(code) : new Error();
  }
  return reply;
}

/** A session of its own, used for nothing else. */
const session = async () =>
  ((await send("sessions", {})) as { token: string }).token;

/** The SHA-256 of a code, in hex. The server never gets the code itself. */
export async function hashOf(code: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(code),
  );
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** Sends the copy. False if it is not known to be saved. */
export async function saveCopy(check: Check, items: Items): Promise<boolean> {
  const { files, reading } = check.getState();
  if (!reading) return false;
  const { bill, pages } = reading;
  // One code for a check, whatever happens to the tries (S78.2).
  const code =
    bill.copy?.code ??
    codeFrom(crypto.getRandomValues(new Uint8Array(codeLength)));
  // "sent" stays if any try got no answer, so that a reload shows the failed screen again (S77.7).
  const before = bill.copy?.state ?? "made";
  if (!(await check.noteCopy({ code, state: before }))) return false;
  let sent = false;
  try {
    // Loaded only now, so that no screen downloads it before a family asks to save (S85.3).
    const { toRecord } = await import("@bill-check/core/record").catch(
      // If our site can be reached, the file is gone: a newer version was published, and no try again can work.
      async (error: unknown) => {
        if (await siteAnswers()) check.appUpdated();
        throw error;
      },
    );
    const token = await session();
    const record = toRecord({
      bill: check.getState().reading!.bill,
      pages,
      items,
      feedback: {
        ratings: bill.ratings,
        usefulness: bill.usefulness,
        recommend: bill.recommend,
        plan: bill.plan,
      },
      codeHash: await hashOf(code),
      pdfFiles: files.flatMap(({ place, type }) =>
        type === "application/pdf" ? [place] : [],
      ),
    });
    // Saved before it leaves, so that a reload knows that it may have arrived.
    if (!record || !(await check.noteCopy({ code, state: "sent" })))
      return false;
    sent = true;
    const { status } = (await send("records", record, token)) as SaveReply;
    if (status !== "saved" && status !== "already_saved") return false;
    // It is saved, also if the phone cannot note that. Then the check says that something went wrong.
    await check.noteCopy({ code, state: "saved" });
    return true;
  } catch (error) {
    // A clear no to this try. It says nothing about an earlier one.
    if (sent && error instanceof Refused)
      await check.noteCopy({ code, state: before });
    return false;
  }
}

export type Deleted = "done" | "wrong" | "unreachable";

/** Deletes the copy of this code. "wrong" deletes nothing. */
export async function deleteCopy(typed: string): Promise<Deleted> {
  const code = toCode(typed);
  if (!code) return "wrong";
  try {
    const token = await session();
    const { deleted } = (await send(
      "records/delete",
      { codeHash: await hashOf(code) },
      token,
    )) as DeleteReply;
    return deleted ? "done" : "wrong";
  } catch {
    return "unreachable";
  }
}

/**
 * F7 S84: sends the counts of one stage. It is tried once, and a count that fails changes nothing for the family.
 * "known" is the session of the bill, so that the server can tell a stage that it has had before. A session ends after
 * some hours. Then nothing was counted, and a new one is used.
 */
export async function sendCounts(
  known: string | null,
  stage: CountStage,
  counts: Counts,
) {
  const body = { stage, counts };
  try {
    try {
      await send("events", body, known ?? (await session()));
    } catch (error) {
      const isOld = error instanceof Refused && error.code === "BAD_TOKEN";
      if (!known || !isOld) throw error;
      await send("events", body, await session());
    }
  } catch {
    // Nothing is counted.
  }
}
