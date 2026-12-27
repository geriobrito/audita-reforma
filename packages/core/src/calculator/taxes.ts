import {
  RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT,
  calculateEffectiveRateScale4,
  roundHalfEvenDiv,
} from "../money.js";
import type { CalculatedTax, CalculatedTaxes } from "./types.js";

export type TaxTerms = Pick<CalculatedTax, "nominalRateScale4" | "reductionScale4">;

/** Base × alíquota efetiva, com um único arredondamento. */
function calculateTax(baseCents: number, terms: TaxTerms): CalculatedTax {
  const effectiveRateScale4 = calculateEffectiveRateScale4(
    terms.nominalRateScale4,
    terms.reductionScale4,
  );
  const valueCents = Number(
    roundHalfEvenDiv(
      BigInt(baseCents) * BigInt(effectiveRateScale4),
      RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT,
    ),
  );
  return { ...terms, effectiveRateScale4, valueCents };
}

/**
 * Conta da calculadora, com as alíquotas como parâmetro. O empate de meio centavo segue a Receita
 * Federal (docs/fontes-calculadora.md, V1 e D1); o auditor arredonda para cima.
 */
export function calculateTaxes(
  baseCents: number,
  terms: Readonly<Record<"cbs" | "ibsUf" | "ibsMun", TaxTerms>>,
): CalculatedTaxes {
  const ibsUf = calculateTax(baseCents, terms.ibsUf);
  const ibsMun = calculateTax(baseCents, terms.ibsMun);
  return {
    cbs: calculateTax(baseCents, terms.cbs),
    ibsUf,
    ibsMun,
    ibsCents: ibsUf.valueCents + ibsMun.valueCents,
  };
}
