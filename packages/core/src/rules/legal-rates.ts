import { isValidAtDate } from "@audita-reforma/dados";
import type { IsoDate, ValidityPeriod } from "@audita-reforma/dados";
import { isInPostponedPeriod } from "./postponement.js";
import type { TaxSliceName } from "./tax-slice.js";

/** Alíquota fixada em lei, na escala inteira 10^-4, com o artigo da LC 214/2025 que a fixa. */
export interface StatutoryRate {
  readonly rateScale4: number;
  readonly article: string;
}

/** Alíquota com a vigência em intervalo fechado [start, end], pela data de emissão. */
interface DatedRate extends StatutoryRate {
  readonly validity: ValidityPeriod;
}

/** Arts. 343 e 346 (fatos geradores de 2026). A NT 2025.002 aplica a 2025 as mesmas alíquotas. */
const TEST_PERIOD: ValidityPeriod = { start: "2025-01-01", end: "2026-12-31" };
/** Art. 344 (fatos geradores de 2027 e 2028). */
const TRANSITION_PERIOD: ValidityPeriod = { start: "2027-01-01", end: "2028-12-31" };

const IBS_TRANSITION: DatedRate = {
  rateScale4: 500,
  article: "art. 344",
  validity: TRANSITION_PERIOD,
};

/**
 * Só os valores que a lei fixa em número. A CBS a partir de 2027 e o IBS a partir de 2029
 * dependem de alíquota de referência publicada à parte e ficam sem valor até a tabela oficial
 * (IT 2026.002) entrar em packages/dados. As vigências de um mesmo tributo não se sobrepõem.
 */
const STATUTORY_RATES: Record<TaxSliceName, readonly DatedRate[]> = {
  gIBSUF: [{ rateScale4: 1_000, article: "art. 343", validity: TEST_PERIOD }, IBS_TRANSITION],
  gIBSMun: [{ rateScale4: 0, article: "art. 343", validity: TEST_PERIOD }, IBS_TRANSITION],
  gCBS: [{ rateScale4: 9_000, article: "art. 346", validity: TEST_PERIOD }],
};

/** Alíquota da lei na data, ou null quando não há número a afirmar (inclusive no bimestre adiado). */
export function findStatutoryRate(name: TaxSliceName, issuedAt: IsoDate): StatutoryRate | null {
  if (isInPostponedPeriod(issuedAt)) {
    return null;
  }
  return STATUTORY_RATES[name].find((rate) => isValidAtDate(rate.validity, issuedAt)) ?? null;
}
