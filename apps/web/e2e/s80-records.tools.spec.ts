import { createHash, randomBytes } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./support";

// The routes of the built site, with its database inside Node. The records are made up.

const ours = { "sec-fetch-site": "same-origin" };
const hash = () => createHash("sha256").update(randomBytes(16)).digest("hex");

const record = (codeHash: string) => ({
  code_hash: codeHash,
  consent_version: "1",
  rules_version: "1",
  reader_version: "pdfjs-1|none|none|read-1|none|none|device_first",
  source: "pdf",
  hospital: "lantern hill hospital",
  city: null,
  bill_month: "2026-03-01",
  nights: 5,
  pages: 1,
  pages_unread: 0,
  gross_paise: 40000,
  usefulness: null,
  nps: null,
  next_step: null,
  lines: [],
  findings: [],
});

async function post(
  request: APIRequestContext,
  route: "records" | "records/delete",
  data: unknown,
) {
  const session = await request.post("/api/v1/sessions", {
    headers: ours,
    data: {},
  });
  const { token } = await session.json();
  const reply = await request.post(`/api/v1/${route}`, {
    headers: { ...ours, authorization: `Bearer ${token}` },
    data: data as object,
  });
  return reply.json();
}

test("S80.3 S81.3 S81.4 the built site saves a record once, and deletes it", async ({
  request,
}) => {
  const codeHash = hash();
  expect(await post(request, "records", record(codeHash))).toEqual({
    status: "saved",
  });
  expect(await post(request, "records", record(codeHash))).toEqual({
    status: "already_saved",
  });
  expect(await post(request, "records/delete", { codeHash: hash() })).toEqual({
    deleted: false,
  });
  expect(await post(request, "records/delete", { codeHash })).toEqual({
    deleted: true,
  });
});

test("S82.2 the built site runs the daily job only with its secret", async ({
  request,
}) => {
  const run = (secret: string) =>
    request.get("/api/v1/jobs/daily", {
      headers: { authorization: `Bearer ${secret}` },
    });
  expect((await run("guess")).status()).toBe(401);
  expect(await (await run("made-up-cron-secret")).json()).toEqual({
    removed: expect.any(Number),
    added: expect.any(Number),
  });
});
