import { isTrusted } from "@bill-check/core";
import { describe, expect, test } from "vitest";
import { pagesWith, planted } from "@/lib/test-tools/planted";
import { scored, sum } from "./made-up-bills";

// S54.2: the misreads of test-bills/planted.json through the whole reading of the app, with all its looks.

describe("S54.2 planted misreads, through all looks", () => {
  test.each(planted.filter(({ expect }) => !expect.risk))(
    "$id",
    async (one) => {
      const { key, pages: seen } = pagesWith(one);
      const file = new Map(key.files.map((name, i) => [name, seen[i]!]));
      const found = await scored(key, {
        sees: (name) => file.get(name)!,
        label: {
          misreads: one.ai.map(({ line, ...more }) => ({
            ...more,
            line,
            page: key.lines.find(({ no }) => no === line)!.page,
          })),
        },
      });
      expect(sum([found]).extra).toEqual([]);
      const rows = found.judged.seen!.flatMap(({ rows }) => rows);
      for (const { line, field, value } of one.expect.settled ?? []) {
        const figure = rows.find(({ serial }) => serial === line)!.figures[
          field
        ];
        expect(figure).toMatchObject({ value });
        expect(isTrusted(figure)).toBe(true);
      }
      const listed = found.judged.unconfirmed.map(({ checkId, row }) => ({
        check: checkId,
        line: row?.serial,
      }));
      if (one.expect.unconfirmed)
        expect(listed).toEqual(one.expect.unconfirmed);
      for (const { check, line } of one.expect.points ?? [])
        expect(
          found.judged.findings.some(
            ({ checkId, lineIds }) =>
              checkId === check &&
              lineIds.some((id) => found.lineNo(id) === line),
          ),
        ).toBe(true);
    },
    30_000,
  );
});
