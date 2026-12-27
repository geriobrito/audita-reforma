import { describe, expect, it } from "vitest";
import { calculateIbsCbs } from "../../src/index.js";
import type { CalculatorInput } from "../../src/index.js";
import { calculateTaxes } from "../../src/calculator/taxes.js";
import { sumCentsSafe } from "../../src/money.js";

/**
 * Entradas e valores esperados dos testes da calculadora aberta da Receita Federal, regime regular
 * 1.7.3, commit 354241487cc78173aa4836084b4a29c4da29d353. Só os valores foram transcritos, sem código.
 * Os arquivos, com SHA-256, estão em docs/fontes-calculadora.md, seções 9 e 10.
 */

interface OfficialCase {
  readonly name: string;
  readonly date: string;
  readonly classTribCode: string;
  readonly baseCents: readonly number[];
  readonly cbs: number;
  readonly ibsUf: number;
  readonly ibsMun: number;
}

const CASES_2026: readonly OfficialCase[] = [
  { name: "Teste_000001_1", date: "2026-01-01", classTribCode: "000001", baseCents: [20_000], cbs: 180, ibsUf: 20, ibsMun: 0 },
  { name: "T1, empate", date: "2026-10-20", classTribCode: "000001", baseCents: [2_500], cbs: 22, ibsUf: 2, ibsMun: 0 },
  { name: "T3, dois itens", date: "2026-10-20", classTribCode: "000001", baseCents: [1_400, 1_400], cbs: 26, ibsUf: 2, ibsMun: 0 },
  { name: "issue_total_cbs, item 1", date: "2026-11-12", classTribCode: "000001", baseCents: [231_579], cbs: 2_084, ibsUf: 232, ibsMun: 0 },
  { name: "issue_total_cbs, item 2", date: "2026-11-12", classTribCode: "000001", baseCents: [69_052], cbs: 621, ibsUf: 69, ibsMun: 0 },
  { name: "Teste_200032_1", date: "2026-01-01", classTribCode: "200032", baseCents: [20_000], cbs: 72, ibsUf: 8, ibsMun: 0 },
  { name: "Teste_200002_1", date: "2026-01-01", classTribCode: "200002", baseCents: [20_000], cbs: 0, ibsUf: 0, ibsMun: 0 },
];

function calculate(input: Pick<CalculatorInput, "date" | "classTribCode" | "operationCents">) {
  const result = calculateIbsCbs({ regime: "regular", excludedCents: 0, ...input });
  if (result.status !== "calculated") {
    throw new Error(`Não calculado: ${JSON.stringify(result)}`);
  }
  return result;
}

describe("calculadora × testes da Receita Federal", () => {
  it.each(CASES_2026)("$name", ({ date, classTribCode, baseCents, cbs, ibsUf, ibsMun }) => {
    const items = baseCents.map((operationCents) =>
      calculate({ date, classTribCode, operationCents }),
    );
    expect(sumCentsSafe(items.map((item) => item.cbs.valueCents), "CBS")).toBe(cbs);
    expect(sumCentsSafe(items.map((item) => item.ibsUf.valueCents), "IBS")).toBe(ibsUf);
    expect(sumCentsSafe(items.map((item) => item.ibsMun.valueCents), "IBS")).toBe(ibsMun);
    expect(sumCentsSafe(items.map((item) => item.ibsCents), "IBS")).toBe(ibsUf + ibsMun);
  });

  // As alíquotas da CBS destes casos são valores de teste da Receita, e não alíquotas oficiais: conferem
  // só a conta.
  it.each([
    { name: "T2", baseCents: 1_200, cbsRate: 88_000, reduction: 0, effective: 88_000, cbs: 106, ibs: 1 },
    { name: "T4", baseCents: 100_000_000, cbsRate: 88_123, reduction: 600_000, effective: 35_249, cbs: 3_524_900, ibs: 20_000 },
    { name: "Teste_000001_5", baseCents: 20_000, cbsRate: 84_000, reduction: 0, effective: 84_000, cbs: 1_680, ibs: 10 },
  ])("$name, com a alíquota informada", ({ baseCents, cbsRate, reduction, effective, cbs, ibs }) => {
    const ibsTerms = { nominalRateScale4: 500, reductionScale4: reduction };
    const taxes = calculateTaxes(baseCents, {
      cbs: { nominalRateScale4: cbsRate, reductionScale4: reduction },
      ibsUf: ibsTerms,
      ibsMun: ibsTerms,
    });
    expect(taxes.cbs).toMatchObject({ effectiveRateScale4: effective, valueCents: cbs });
    expect(taxes.ibsUf.valueCents).toBe(ibs);
    expect(taxes.ibsMun.valueCents).toBe(ibs);
    expect(taxes.ibsCents).toBe(2 * ibs);
  });
});
