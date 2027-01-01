import type { ErrorCode, ErrorReply } from "@bill-check/core";

// Every "no" of the server. An error holds a code from a fixed list and nothing of the request.

const status: Record<ErrorCode, number> = {
  BAD_TOKEN: 401,
  BAD_REQUEST: 400,
  PAGE_TOO_LARGE: 413,
  NOT_A_BILL: 422,
  UNREADABLE: 422,
  PAGE_CUT_OFF: 422,
  BAD_READING: 502,
  DAILY_LIMIT: 429,
  MONTHLY_LIMIT: 429,
  COST_LIMIT: 429,
  NO_LOOKS_LEFT: 429,
  BUSY: 503,
  SAVE_FAILED: 502,
};

export class Refusal extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly retryAfterSeconds?: number,
  ) {
    super(code);
  }
}

const headers = { "Cache-Control": "no-store" };

export const reply = (body: unknown) => Response.json(body, { headers });

export function refuse({ code, retryAfterSeconds }: Refusal): Response {
  const body: ErrorReply = {
    error: {
      code,
      ...(retryAfterSeconds !== undefined && { retryAfterSeconds }),
    },
  };
  return Response.json(body, { status: status[code], headers });
}
