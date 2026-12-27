import { describe, expect, it } from "vitest";
import {
  MAX_MONEY_CENTS,
  XmlParseError,
  bpsToScale4,
  calculateEffectiveRateScale4,
  calculateExpectedTaxCents,
  formatCentsBrl,
  formatRateScale4Percent,
  parseMoneyToCents,
  parseRateToScale4,
  sumCentsSafe,
  utf8ByteLength,
} from "../src/index.js";
import { roundHalfEvenDiv, roundHalfUpDiv } from "../src/money.js";

describe("@audita-reforma/core — aritmética monetária exata e escalas (sem float)", () => {
  it("converte valores monetários em centavos inteiros exatos e rejeita valores fora do limite seguro", () => {
    expect(parseMoneyToCents("0", "vBC")).toBe(0);
    expect(parseMoneyToCents("0.00", "vBC")).toBe(0);
    expect(parseMoneyToCents("100.00", "vBC")).toBe(10_000);
    expect(parseMoneyToCents("12345.67", "vBC")).toBe(1_234_567);
    expect(parseMoneyToCents("9999999999999.99", "vBC")).toBe(MAX_MONEY_CENTS);

    expect(() => parseMoneyToCents("-1.00", "vBC")).toThrow(XmlParseError);
    expect(() => parseMoneyToCents("100.001", "vBC")).toThrow(XmlParseError);
    expect(() => parseMoneyToCents("1e10", "vBC")).toThrow(XmlParseError);
    expect(() => parseMoneyToCents("99999999999999.99", "vBC")).toThrow(XmlParseError);
    expect(() => parseMoneyToCents("NaN", "vBC")).toThrow(XmlParseError);
    expect(() => parseMoneyToCents("Infinity", "vBC")).toThrow(XmlParseError);
  });

  it("preserva até 4 casas decimais de percentual (escala 10^-4) e valida faixa 0..100%", () => {
    expect(parseRateToScale4("0", "pCBS")).toBe(0);
    expect(parseRateToScale4("0.9000", "pCBS")).toBe(9_000);
    expect(parseRateToScale4("0.1234", "pAliqEfet")).toBe(1_234);
    expect(parseRateToScale4("60", "pRedAliq")).toBe(600_000);
    expect(parseRateToScale4("100.0000", "pRedAliq")).toBe(1_000_000);
    expect(bpsToScale4(6_000)).toBe(600_000);

    expect(() => parseRateToScale4("100.0001", "pRedAliq")).toThrow(XmlParseError);
    expect(() => parseRateToScale4("-0.10", "pDif")).toThrow(XmlParseError);
    expect(() => parseRateToScale4("1.12345", "pCBS")).toThrow(XmlParseError);
  });

  it("recalcula alíquota efetiva com 4 casas (BigInt half-up), incluindo compra governamental", () => {
    // 1.0000% com redução de 60% = 0.4000%
    expect(calculateEffectiveRateScale4(10_000, 600_000, 0)).toBe(4_000);
    // 0.8888% com redução de 30% = 0.62216% -> arredondamento half-up na 4ª casa = 0.6222%
    expect(calculateEffectiveRateScale4(8_888, 300_000, 0)).toBe(6_222);
    // Compra governamental: 10.0000% * (1 - 60%) * (1 - 25%) = 3.0000%
    expect(calculateEffectiveRateScale4(100_000, 600_000, 250_000)).toBe(30_000);
  });

  it("calcula tributo em centavos exatos com redução de BC, diferimento e devolução", () => {
    // Base 1000,00 - RedBC 200,00 = 800,00; taxa 0,1234% -> 0,9872 -> R$ 0,99; menos vDif 0,10 e vDevTrib 0,05 = R$ 0,84
    const tax = calculateExpectedTaxCents({
      baseCents: 100_000,
      baseReductionCents: 20_000,
      effectiveRateScale4: 1_234,
      deferralCents: 10,
      refundCents: 5,
    });
    expect(tax).toBe(84);
  });

  it("mede tamanho real em bytes UTF-8 (distinto de string.length)", () => {
    expect(utf8ByteLength("abc")).toBe(3);
    expect(utf8ByteLength("ção")).toBe(5); // 'ç' (2) + 'ã' (2) + 'o' (1)
    expect(utf8ByteLength("😀")).toBe(4);
    expect(formatCentsBrl(123_456)).toBe("R$ 1.234,56");
    expect(formatRateScale4Percent(1_234)).toBe("0,1234%");
    expect(sumCentsSafe([10, 20, 30], "soma")).toBe(60);
  });

  it("leva o empate para o algarismo par só na função da calculadora", () => {
    const cases: ReadonlyArray<readonly [bigint, bigint, bigint]> = [
      // numerador sobre 10, empate para o par, empate para cima
      [0n, 0n, 0n],
      [4n, 0n, 0n],
      [5n, 0n, 1n],
      [6n, 1n, 1n],
      [15n, 2n, 2n],
      [25n, 2n, 3n],
      [26n, 3n, 3n],
      [35n, 4n, 4n],
    ];
    for (const [numerator, even, up] of cases) {
      expect(roundHalfEvenDiv(numerator, 10n), `${numerator}/10`).toBe(even);
      expect(roundHalfUpDiv(numerator, 10n), `${numerator}/10`).toBe(up);
    }
    expect(() => roundHalfEvenDiv(-1n, 10n)).toThrow(RangeError);
    expect(() => roundHalfEvenDiv(1n, 0n)).toThrow(RangeError);
  });
});
