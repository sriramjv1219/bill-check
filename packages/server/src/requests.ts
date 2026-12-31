import {
  everyWhy,
  isRightWhy,
  mostPages,
  mostPicture,
  mostRequest,
  type Look,
  type PageInput,
  type ReadRequest,
  type TextPiece,
  type Why,
} from "@bill-check/core";
import { Refusal } from "./errors";

// Checks what comes in, before anything else is done with it. Unknown fields are dropped. They are never stored, sent
// on or logged.

/** Only our own site may ask. A browser that does not say where a request comes from names at least its origin. */
export function checkSource(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin") return;
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  if (site === null && origin && host && URL.canParse(origin))
    if (new URL(origin).host === host) return;
  throw new Refusal("BAD_REQUEST");
}

/** Reads the body, and stops as soon as it is too long. */
export async function bodyOf(
  request: Request,
  most: number = mostRequest,
): Promise<Record<string, unknown>> {
  if (!/^application\/json\b/.test(request.headers.get("content-type") ?? ""))
    throw new Refusal("BAD_REQUEST");
  if (Number(request.headers.get("content-length") ?? 0) > most)
    throw new Refusal("PAGE_TOO_LARGE");
  const parts: Uint8Array[] = [];
  let length = 0;
  const reader = request.body?.getReader();
  for (;;) {
    const { done, value: part } = (await reader?.read()) ?? { done: true };
    if (done || !part) break;
    length += part.length;
    if (length > most) throw new Refusal("PAGE_TOO_LARGE");
    parts.push(part);
  }
  try {
    const body: unknown = JSON.parse(Buffer.concat(parts).toString("utf8"));
    if (typeof body === "object" && body && !Array.isArray(body))
      return body as Record<string, unknown>;
  } catch {
    // It is not said what was wrong, because the message of a parser repeats the text.
  }
  throw new Refusal("BAD_REQUEST");
}

export function toAllowance({ totalPages }: Record<string, unknown>): number {
  if (!Number.isInteger(totalPages)) throw new Refusal("BAD_REQUEST");
  const total = totalPages as number;
  if (total < 1 || total > mostPages) throw new Refusal("BAD_REQUEST");
  return total;
}

const isText = (value: unknown, most: number): value is string =>
  typeof value === "string" && value.length <= most;

function toPicture(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(value))
    throw new Refusal("BAD_REQUEST");
  if (value.length * 0.75 > mostPicture + 3)
    throw new Refusal("PAGE_TOO_LARGE");
  // The first bytes of a JPEG.
  if (!value.startsWith("/9j/")) throw new Refusal("BAD_REQUEST");
  return value;
}

function toPieces(value: unknown): TextPiece[] {
  if (!Array.isArray(value) || !value.length || value.length > 5000)
    throw new Refusal("BAD_REQUEST");
  return value.map((one: Partial<TextPiece> | null) => {
    const { n, text, x, y } = one ?? {};
    if (
      !Number.isInteger(n) ||
      !isText(text, 1000) ||
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    )
      throw new Refusal("BAD_REQUEST");
    return { n: n!, text, x: x!, y: y! };
  });
}

const looks: Look[] = ["first", "retake", "half", "check", "again"];

/** A reading request, with "why" left out if this version does not know it. */
export type Asked = Unexplained<ReadRequest>;
/** Each kind of request keeps its own fields. */
type Unexplained<T> = T extends unknown
  ? Omit<T, "why"> & { why: Why | null }
  : never;

export function toReadRequest(body: Record<string, unknown>): Asked {
  const { look, kind, why, firstForPage } = body;
  if (
    !looks.includes(look as Look) ||
    (kind !== "text" && kind !== "image") ||
    typeof firstForPage !== "boolean" ||
    !isText(why, 40)
  )
    throw new Refusal("BAD_REQUEST");
  // A newer page of the app can send a reason that is not known here. The page is read all the same.
  const known = everyWhy.find((one) => one === why) ?? null;
  if (known && !isRightWhy(look as Look, kind, known))
    throw new Refusal("BAD_REQUEST");
  const base = { why: known, firstForPage };
  if (kind === "text") {
    if (look !== "first") throw new Refusal("BAD_REQUEST");
    return { ...base, look, kind, pieces: toPieces(body.pieces) } as Asked;
  }
  const jpeg = toPicture(body.jpeg);
  if (look !== "check" && look !== "again")
    return { ...base, look, kind, jpeg } as Asked;
  const { want, items } = body;
  if (
    !["rows", "totals", "dates"].includes(want as string) ||
    !Array.isArray(items) ||
    items.length > 200 ||
    !items.every((item) => isText(item, 500))
  )
    throw new Refusal("BAD_REQUEST");
  return { ...base, look, kind, jpeg, want, items } as Asked;
}

export type { PageInput };
