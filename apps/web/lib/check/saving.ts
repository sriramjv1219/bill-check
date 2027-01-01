import type { DeleteReply, Items, SaveReply } from "@bill-check/core";
import { toRecord } from "@bill-check/core/record";
import { codeFrom, codeLength, toCode } from "@bill-check/core/record-code";
import type { Check } from "./check";

// F7: saving a copy without names, and deleting it. These are the only requests this makes. Nothing is sent unless
// the family pressed "Save a copy" or "Delete".

const limit = 15_000;

/** The server said no, so nothing was stored or deleted. Without this, no answer says what happened. */
class Refused extends Error {}

async function send(route: string, body: unknown, token?: string) {
  const response = await fetch(`/api/v1/${route}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(limit),
    credentials: "omit",
  });
  const reply = (await response.json()) as unknown;
  if (!response.ok) throw new Refused();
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
  // F7 Q1: assumed. "sent" stays if any try got no answer, because that copy may have arrived.
  const before = bill.copy?.state ?? "made";
  if (!(await check.noteCopy({ code, state: before }))) return false;
  let sent = false;
  try {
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
    return await check.noteCopy({ code, state: "saved" });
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
