import { describe, expect, it } from "vitest";
import { diffTableRecords } from "../scripts/diff-tables.mjs";
import { parseCbsRateRows } from "../scripts/parsers.mjs";

const text = (value: string) => ({ type: "s", value });
const number = (value: string) => ({ type: "", value });
const EMPTY = number("");
const TITLE = { A: text("Aliquota da CBS"), B: EMPTY };
const HEADER = { A: text("Ano"), B: text("Alíquota") };

function parse(...rows: readonly object[]) {
  return parseCbsRateRows([TITLE, HEADER, ...rows], "fonte-sintetica");
}

describe("parseCbsRateRows", () => {
  it("converte a fração do Excel em pontos-base exatos e ordena por ano", () => {
    const entries = parse(
      { A: number("2027"), B: number("0.104") },
      { A: EMPTY, B: EMPTY },
      { A: number("2026"), B: number("8.9999999999999993E-3") },
    );
    expect(entries.map(({ year, rateBps }) => [year, rateBps])).toEqual([
      [2026, 90],
      [2027, 1_040],
    ]);
    expect(entries[1]?.validity).toEqual({ start: "2027-01-01", end: "2027-12-31" });
  });

  it("mantém sem número o ano que aguarda legislação", () => {
    const [entry] = parse({ A: number("2027"), B: text("Aguarda legislação") });
    expect(entry).toMatchObject({ rateBps: null, rateText: "Aguarda legislação" });
  });

  it.each<[string, readonly object[]]>([
    ["texto no lugar da alíquota", [{ A: number("2027"), B: text("10,4%") }]],
    ["alíquota vazia", [{ A: number("2027"), B: EMPTY }]],
    ["alíquota maior que 100%", [{ A: number("2027"), B: number("10.4") }]],
    ["mais de duas casas no percentual", [{ A: number("2027"), B: number("0.104055") }]],
    ["ano que não é ano", [{ A: text("jan/2027"), B: number("0.104") }]],
    [
      "ano repetido",
      [
        { A: number("2027"), B: number("0.104") },
        { A: number("2027"), B: number("0.105") },
      ],
    ],
    ["coluna nova", [{ A: number("2027"), B: number("0.104"), C: text("exceto combustíveis") }]],
    ["nenhum ano", []],
  ])("interrompe a importação: %s", (_label, rows) => {
    expect(() => parse(...rows)).toThrow();
  });

  it("interrompe a importação sem o cabeçalho esperado", () => {
    expect(() => parseCbsRateRows([TITLE], "fonte-sintetica")).toThrow(/Cabeçalho/);
  });

  it("o robô compara os registros pelo ano", () => {
    const before = parse({ A: number("2027"), B: text("aguarda legislação") });
    const after = parse(
      { A: number("2027"), B: number("0.104") },
      { A: number("2028"), B: text("aguarda legislação") },
    );
    const diff = diffTableRecords(before, after);
    expect(diff.added).toEqual([{ code: "2028", label: "aguarda legislação" }]);
    expect(diff.changed[0]?.code).toBe("2027");
    expect(diff.changed[0]?.fields).toContainEqual({ path: "rateBps", before: null, after: 1_040 });
  });
});
