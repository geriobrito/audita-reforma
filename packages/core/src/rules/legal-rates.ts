import type { TaxSliceName } from "./tax-slice.js";

/** Alíquota fixada em lei, na escala inteira 10^-4, com o artigo da LC 214/2025 que a fixa. */
export interface StatutoryRate {
  readonly rateScale4: number;
  readonly article: string;
}

const IBS_UF_TEST: StatutoryRate = { rateScale4: 1_000, article: "art. 343" };
const IBS_MUN_TEST: StatutoryRate = { rateScale4: 0, article: "art. 343" };
const IBS_TRANSITION: StatutoryRate = { rateScale4: 500, article: "art. 344" };
const CBS_TEST: StatutoryRate = { rateScale4: 9_000, article: "art. 346" };

/**
 * Só os valores que a lei fixa em número, por ano de emissão. A CBS a partir de 2027 e o IBS a
 * partir de 2029 dependem de alíquota de referência publicada à parte e ficam sem valor até a
 * tabela oficial (IT 2026.002) entrar em packages/dados. A NT 2025.002 aplica a 2025 as mesmas
 * alíquotas de 2026.
 */
const STATUTORY_RATES: Record<TaxSliceName, Readonly<Record<string, StatutoryRate>>> = {
  gIBSUF: {
    "2025": IBS_UF_TEST,
    "2026": IBS_UF_TEST,
    "2027": IBS_TRANSITION,
    "2028": IBS_TRANSITION,
  },
  gIBSMun: {
    "2025": IBS_MUN_TEST,
    "2026": IBS_MUN_TEST,
    "2027": IBS_TRANSITION,
    "2028": IBS_TRANSITION,
  },
  gCBS: { "2025": CBS_TEST, "2026": CBS_TEST },
};

export function findStatutoryRate(name: TaxSliceName, year: string): StatutoryRate | null {
  return STATUTORY_RATES[name][year] ?? null;
}
