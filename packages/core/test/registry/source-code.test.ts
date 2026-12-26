import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as publicApi from "../../src/index.js";
import { NT_RULES } from "../../src/rules/registry/nt-rules.js";
import { PERIODS } from "../../src/rules/registry/periods.js";
import { WINDOWS } from "../../src/rules/registry/windows.js";

/** O registro só vale se não houver caminho por fora dele. */

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src");
const CATALOG = path.resolve(SRC, "../../../apps/web/src/components/RulesSection.tsx");

interface SourceLine {
  readonly file: string;
  readonly number: number;
  readonly text: string;
}

const isComment = (text: string): boolean => /^\s*(?:\/\/|\/?\*)/.test(text);
const LINES: readonly SourceLine[] = fs
  .readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((name) => name.endsWith(".ts"))
  .flatMap((name) =>
    fs
      .readFileSync(path.join(SRC, name), "utf8")
      .split(/\r?\n/)
      .map((text, index) => ({ file: name.replaceAll("\\", "/"), number: index + 1, text })),
  )
  .filter(({ text }) => !isComment(text));

const find = (pattern: RegExp, allowed: readonly string[]): readonly string[] =>
  LINES.filter(({ file, text }) => !allowed.includes(file) && pattern.test(text)).map(
    ({ file, number, text }) => `${file}:${number}: ${text.trim()}`,
  );

/** Datas escritas nas mensagens, que devem ser limites de um período registrado. */
const listTextDates = (text: string): readonly string[] =>
  [...text.matchAll(/\b(\d{2})\/(\d{2})\/(20\d{2})\b/g)].map(
    ([, day, month, year]) => `${year}-${month}-${day}`,
  );
const PERIOD_LIMITS: ReadonlySet<string | null> = new Set(
  [...Object.values(PERIODS), ...Object.values(WINDOWS)].flatMap(({ start, end }) => [start, end]),
);
/** Datas que identificam um documento, e não uma vigência: LC 227/2026 e comunicados. */
const DOCUMENT_DATES: ReadonlySet<string> = new Set([
  "2026-01-13",
  "2026-08-07",
  "2026-10-29",
  "2026-12-23",
]);
const findUnregisteredDates = (text: string): readonly string[] =>
  listTextDates(text).filter((date) => !PERIOD_LIMITS.has(date) && !DOCUMENT_DATES.has(date));

describe("registro: nada por fora", () => {
  it("achado e aviso só saem de create.ts; types.ts só declara os formatos", () => {
    const allowed = ["rules/registry/create.ts", "types.ts"];
    expect(find(/\b(?:ruleCode|severity):\s*["'`]|\bNOT_CHECKED\b/, allowed)).toEqual([]);
  });

  it("data de vigência só fica em periods.ts", () => {
    // sources.ts guarda o dia da consulta, e decisions.ts, o da decisão; publishedAt é a publicação do
    // esquema.
    const allowed = ["periods.ts", "sources.ts", "decisions.ts"].map(
      (name) => `rules/registry/${name}`,
    );
    const dates = [
      ...find(/["'`]20\d{2}(?:-\d{2}){0,2}["'`T]/, allowed),
      ...find(/(?:[=<>]|\bcase)\s*20[2-9]\d\b/, allowed),
    ];
    expect(dates.filter((line) => !/\bpublishedAt: /.test(line))).toEqual([]);
  });

  it("toda data citada nas mensagens é limite de um período registrado", () => {
    const wrong = LINES.filter(({ file }) => !file.startsWith("rules/registry/")).flatMap(
      ({ file, number, text }) =>
        findUnregisteredDates(text).map((date) => `${file}:${number}: ${date}`),
    );
    expect(wrong).toEqual([]);
    expect(findUnregisteredDates(fs.readFileSync(CATALOG, "utf8"))).toEqual([]);
  });

  it("toda rejeição da SEFAZ citada nas mensagens está em nt-rules.ts", () => {
    const registered = new Set<string>(Object.values(NT_RULES).map(({ rejection }) => rejection));
    const cited = LINES.flatMap(({ text }) =>
      [...text.matchAll(/\brejeição (\d{3,4})\b/g)].map(([, code]) => code ?? ""),
    );
    expect(cited.length).toBeGreaterThan(0);
    expect(cited.filter((code) => !registered.has(code))).toEqual([]);
  });

  it("o registro não sai na API pública", () => {
    const exports = LINES.filter(({ file }) => file === "index.ts").map(({ text }) => text);
    expect(exports.filter((text) => text.includes("registry"))).toEqual([]);
    expect(Object.keys(publicApi)).not.toContain("getRuleEntryId");
  });

  it("as regras importam só o tipo das entradas, para não pesar no site", () => {
    const entries = /^(?!import type).*from ".*\/(?:nfe|nfse)-(?:findings|notices)\.js"/;
    expect(find(entries, [])).toEqual([]);
  });
});
