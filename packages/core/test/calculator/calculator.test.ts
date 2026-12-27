import { describe, expect, it } from "vitest";
import { CLASS_TRIB_ENTRIES } from "@audita-reforma/dados";
import {
  MAX_MONEY_CENTS,
  calculateEffectiveRateScale4,
  calculateIbsCbs,
  splitLegalCitations,
} from "../../src/index.js";
import type { CalculatorInput, CalculatorRegime, CalculatorResult } from "../../src/index.js";

const DATE_2026 = "2026-12-15";
const DATE_ESTIMATE = "2027-01-15";
const DATE_2027 = "2027-03-15";

function run(input: Partial<CalculatorInput> = {}): CalculatorResult {
  return calculateIbsCbs({
    date: DATE_2026,
    regime: "regular",
    classTribCode: "000001",
    operationCents: 100_000,
    excludedCents: 0,
    ...input,
  });
}

function runCalculated(input: Partial<CalculatorInput> = {}) {
  const result = run(input);
  if (result.status !== "calculated") {
    throw new Error(`Não calculado: ${JSON.stringify(result)}`);
  }
  return result;
}

const getValues = (input: Partial<CalculatorInput>): readonly number[] => {
  const { cbs, ibsUf, ibsMun, ibsCents } = runCalculated(input);
  return [cbs.valueCents, ibsUf.valueCents, ibsMun.valueCents, ibsCents];
};

describe("calculadora: valores feitos à mão", () => {
  it.each([
    // 857,50 × 0,9% = 7,7175; × 0,1% = 0,8575
    ["2026", { date: DATE_2026, operationCents: 85_750 }, [772, 86, 0, 86]],
    // 857,50 × 10,4% = 89,18; × 0,05% = 0,42875
    ["2027", { date: DATE_2027, operationCents: 85_750 }, [8_918, 43, 43, 86]],
    // 12,00 × 10,4% = 1,248; × 0,05% = 0,006 em cada parcela: 0,02, e não 0,01
    ["IBS em duas parcelas", { date: DATE_2027, operationCents: 1_200 }, [125, 1, 1, 2]],
    // 1.000,00 × 0,54% e × 0,06%
    ["redução de 40%", { classTribCode: "200047" }, [540, 60, 0, 60]],
    // 1.000,00 × 7,28% e × 0,035%
    ["redução de 30%", { date: DATE_2027, classTribCode: "200052" }, [7_280, 35, 35, 70]],
    // CBS com redução de 100%; IBS com 60%: 1.000,00 × 0,02%
    ["reduções diferentes", { date: DATE_2027, classTribCode: "200025" }, [0, 20, 20, 40]],
    // Empates: 25,00 × 0,9% = 0,225 e 75,00 × 0,9% = 0,675
    ["empate para baixo", { operationCents: 2_500 }, [22, 2, 0, 2]],
    ["empate para cima", { operationCents: 7_500 }, [68, 8, 0, 8]],
    ["valor zero", { operationCents: 0 }, [0, 0, 0, 0]],
    ["maior valor do leiaute", { operationCents: MAX_MONEY_CENTS }, [9_000_000_000_000, 1_000_000_000_000, 0, 1_000_000_000_000]],
  ] as const)("%s", (_name, input, expected) => {
    expect(getValues(input)).toEqual(expected);
  });

  it("tira da base os valores informados", () => {
    const result = runCalculated({ operationCents: 100_000, excludedCents: 14_250 });
    expect(result.baseCents).toBe(85_750);
    expect(result.cbs.valueCents).toBe(772);
    expect(getValues({ excludedCents: 100_000 })).toEqual([0, 0, 0, 0]);
  });

  it("nenhuma alíquota efetiva precisa de arredondamento", () => {
    for (const { reductionCbsBps, reductionIbsBps } of CLASS_TRIB_ENTRIES) {
      for (const [rate, bps] of [
        [9_000, reductionCbsBps],
        [104_000, reductionCbsBps],
        [1_000, reductionIbsBps],
        [500, reductionIbsBps],
      ] as const) {
        expect((rate * (10_000 - bps)) % 10_000).toBe(0);
        expect(calculateEffectiveRateScale4(rate, bps * 100)).toBe((rate * (10_000 - bps)) / 10_000);
      }
    }
  });
});

describe("calculadora: datas", () => {
  it.each([
    ["2025-12-31", "beforeLaw"],
    ["2026-01-01", [9_000, 1_000, 0], false],
    ["2026-12-31", [9_000, 1_000, 0], false],
    ["2027-01-01", [104_000, 500, 500], true],
    ["2027-02-28", [104_000, 500, 500], true],
    ["2027-03-01", [104_000, 500, 500], false],
    ["2027-12-31", [104_000, 500, 500], false],
    ["2028-01-01", "missingRate"],
    ["2028-12-31", "missingRate"],
    ["2029-01-01", "missingRate"],
  ] as const)("%s", (date, expected, isEstimate = false) => {
    if (typeof expected === "string") {
      expect(run({ date })).toMatchObject({ status: "notCalculated", cause: expected });
      return;
    }
    const { cbs, ibsUf, ibsMun, ...result } = runCalculated({ date });
    expect([cbs, ibsUf, ibsMun].map((tax) => tax.nominalRateScale4)).toEqual(expected);
    expect(result.isEstimate).toBe(isEstimate);
  });

  it("janeiro e fevereiro de 2027 levam o aviso do STF e as alíquotas do comunicado", () => {
    const { notices, sources } = runCalculated({ date: DATE_ESTIMATE });
    expect(notices[0]).toMatch(/^Estimativa\..*STF.*10,4% de CBS e 0,1% de IBS.*não cria obrigação/);
    expect(sources.join("\n")).toMatch(/Comunicado Conjunto RFB\/CGIBS de 23\/12\/2026/);
    // Os arts. 344 e 347 são da regra adiada: não fundamentam a estimativa.
    expect(sources.join("\n")).not.toMatch(/art\. 34[47]\b/);
    expect(runCalculated({ date: DATE_2027 }).notices).toEqual([]);
  });

  it("2026 lembra a dispensa de recolhimento", () => {
    expect(runCalculated().notices).toEqual([expect.stringContaining("art. 348, § 1º")]);
  });

  it("sem número oficial, diz o que falta e o ano", () => {
    expect(run({ date: "2028-06-15" })).toMatchObject({ reason: expect.stringMatching(/CBS para 2028/) });
    expect(run({ date: "2029-06-15" })).toMatchObject({ reason: expect.stringMatching(/IBS e CBS para 2029/) });
  });
});

describe("calculadora: resposta por código", () => {
  // Único dia em que todos os códigos da tabela estão em vigor.
  const byStatus = (status: CalculatorResult["status"]) =>
    CLASS_TRIB_ENTRIES.filter(
      ({ code }) => run({ date: "2026-01-01", classTribCode: code }).status === status,
    ).map(({ code }) => code);

  it("calcula 62 códigos, de alíquota padrão", () => {
    const expected = CLASS_TRIB_ENTRIES.map(({ code }) => code).filter(
      (code) => /^(?:000|200)/.test(code) && !["000005", "200022", "200024"].includes(code),
    );
    expect(byStatus("calculated")).toEqual(expected);
    expect(expected).toHaveLength(62);
  });

  it("não tem IBS e CBS a calcular em 44 códigos", () => {
    const codes = byStatus("untaxed");
    expect(codes).toHaveLength(44);
    expect(codes.every((code) => /^4[01]0/.test(code))).toBe(true);
  });

  it("os outros 76 saem sem valor e com o motivo próprio", () => {
    const codes = byStatus("notCalculated");
    expect(codes).toHaveLength(76);
    for (const code of codes) {
      const result = run({ date: "2026-01-01", classTribCode: code });
      expect(result, code).toMatchObject({ cause: "codeNotCovered" });
      expect(result, code).not.toHaveProperty("cbs");
      expect(result, code).not.toMatchObject({ reason: "A calculadora ainda não cobre este código." });
    }
  });

  it("a resposta por código é a mesma em toda data com alíquota", () => {
    for (const { code, validity } of CLASS_TRIB_ENTRIES) {
      if (validity.end === null) {
        const { status } = run({ date: "2026-01-01", classTribCode: code });
        expect(run({ date: DATE_ESTIMATE, classTribCode: code }).status, code).toBe(status);
        expect(run({ date: DATE_2027, classTribCode: code }).status, code).toBe(status);
      }
    }
  });

  it("código fora de vigência não é calculado", () => {
    expect(run({ date: "2026-01-02", classTribCode: "220001" })).toMatchObject({
      status: "notCalculated",
      cause: "codeNotInForce",
      reason: expect.stringContaining("02/01/2026"),
    });
  });

  it("etanol anidro com destinação diversa expõe o conflito entre a lei e a tabela", () => {
    expect(run({ classTribCode: "000005" })).toMatchObject({
      cause: "codeNotCovered",
      reason: expect.stringMatching(/^As fontes se contradizem/),
    });
  });

  it("regime específico com alíquota a pagar pede a conferência da base", () => {
    const hasBaseNotice = (classTribCode: string): boolean =>
      runCalculated({ classTribCode }).notices.some((notice) => notice.includes("regime específico"));
    expect(["200027", "200046", "200047", "200048", "200051"].map(hasBaseNotice)).not.toContain(false);
    // Regimes diferenciados e redução de 100%.
    expect(["000001", "200028", "200052", "200017"].map(hasBaseNotice)).not.toContain(true);
  });
});

describe("calculadora: regime do contribuinte", () => {
  it.each<readonly [CalculatorRegime, string, string]>([
    ["simples", DATE_2026, "Em 2026, as alíquotas de teste"],
    ["simplesExcess", DATE_2026, "Em 2026, as alíquotas de teste"],
    ["simplesRegular", DATE_2026, "só produz efeito a partir de 01/01/2027"],
    ["simples", DATE_ESTIMATE, "falta ato oficial"],
    ["simples", DATE_2027, "PGDAS-D"],
    ["simplesExcess", DATE_2027, "Acima do sublimite"],
    ["mei", DATE_2026, "valor fixo mensal"],
    ["mei", "2027-01-01", "dispensado de destacar"],
  ])("%s em %s só explica", (regime, date, reason) => {
    const result = run({ regime, date });
    expect(result).toMatchObject({ status: "notCalculated", cause: "regime" });
    expect(result).toMatchObject({ reason: expect.stringContaining(reason) });
    expect(result).not.toHaveProperty("cbs");
  });

  it("a dispensa do MEI só é citada desde 01/01/2027", () => {
    expect(run({ regime: "mei", date: "2026-12-31" })).not.toMatchObject({
      reason: expect.stringContaining("dispensado"),
    });
  });

  it("o regime responde mesmo sem código e sem valor", () => {
    expect(run({ regime: "simples", classTribCode: "", operationCents: Number.NaN })).toMatchObject({
      cause: "regime",
    });
  });

  it("Simples no regime regular é calculado desde 2027, com o aviso da base", () => {
    for (const date of [DATE_ESTIMATE, DATE_2027]) {
      const simples = runCalculated({ regime: "simplesRegular", date });
      const regular = runCalculated({ date });
      expect({ ...simples, notices: [], sources: [] }).toEqual({ ...regular, notices: [], sources: [] });
      expect(simples.isEstimate).toBe(date === DATE_ESTIMATE);
      expect(simples.notices).toEqual([...regular.notices, expect.stringContaining("pagos no DAS")]);
    }
  });
});

describe("calculadora: entradas e fontes", () => {
  it.each<readonly [Partial<CalculatorInput>, keyof CalculatorInput]>([
    [{ date: "2026-02-30" }, "date"],
    [{ date: "" }, "date"],
    [{ classTribCode: "" }, "classTribCode"],
    [{ classTribCode: "999999" }, "classTribCode"],
    [{ classTribCode: "constructor" }, "classTribCode"],
    [{ operationCents: Number.NaN }, "operationCents"],
    [{ operationCents: 10.5 }, "operationCents"],
    [{ operationCents: -1 }, "operationCents"],
    [{ operationCents: MAX_MONEY_CENTS + 1 }, "operationCents"],
    [{ excludedCents: -1 }, "excludedCents"],
    [{ operationCents: 100, excludedCents: 101 }, "excludedCents"],
  ])("%j pede correção em %s", (input, field) => {
    expect(run(input)).toMatchObject({ status: "invalid", field });
  });

  it("toda resposta sem erro de entrada traz fonte, sem repetição", () => {
    for (const { code } of CLASS_TRIB_ENTRIES) {
      for (const date of ["2026-01-01", DATE_ESTIMATE, DATE_2027, "2028-01-01"]) {
        const result = run({ date, classTribCode: code });
        const sources = result.status === "invalid" ? [] : result.sources;
        expect(sources.length, `${code} em ${date}`).toBeGreaterThan(0);
        expect(new Set(sources).size, `${code} em ${date}`).toBe(sources.length);
      }
    }
  });

  it("em 2026, a redução cita a alínea do regime diferenciado ou a do específico", () => {
    const getSources = (classTribCode: string): string =>
      runCalculated({ classTribCode }).sources.join("\n");
    expect(getSources("200032")).toMatch(/art\. 348, III, "a"/);
    expect(getSources("200032")).not.toMatch(/art\. 348, III, "b"/);
    expect(getSources("200047")).toMatch(/art\. 348, III, "b"/);
    expect(getSources("200047")).not.toMatch(/art\. 348, III, "a"/);
  });

  it("as fontes do cálculo viram link oficial, salvo o acordo do STF", () => {
    const hasLink = (source: string): boolean =>
      splitLegalCitations(source).some(({ link }) => link !== undefined);
    for (const date of [DATE_2026, DATE_ESTIMATE, DATE_2027]) {
      const { sources } = runCalculated({ date, classTribCode: "200032" });
      const unlinked = sources.filter((source) => !hasLink(source));
      expect(unlinked.filter((source) => !source.startsWith("Acordo nas ADIs"))).toEqual([]);
    }
  });
});
