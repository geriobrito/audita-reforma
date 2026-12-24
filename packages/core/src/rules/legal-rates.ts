import { findCbsRate, findCbsReference, isValidAtDate } from "@audita-reforma/dados";
import type { IsoDate, ValidityPeriod } from "@audita-reforma/dados";
import { bpsToScale4 } from "../money.js";
import { findLegalActTitle } from "./legal-basis.js";
import { isInPostponedPeriod } from "./postponement.js";
import type { TaxSliceName } from "./tax-slice.js";

/** Alíquota legal, na escala inteira 10^-4, com o artigo da LC 214/2025 que a determina. */
export interface StatutoryRate {
  readonly rateScale4: number;
  readonly article: string;
  /** Ato que fixa o número usado no cálculo, quando ele não está na própria lei. */
  readonly act?: string;
  /**
   * true quando a divergência é erro: alíquota em número na lei para 2026 (IBS) ou na tabela
   * oficial de alíquotas (CBS). O IBS de 2027 em diante e o ano da CBS sem número na tabela seguem
   * como aviso.
   */
  readonly isConfirmed: boolean;
}

/** Alíquota com a vigência em intervalo fechado [start, end], pela data de emissão. */
interface DatedRate extends Omit<StatutoryRate, "isConfirmed"> {
  readonly validity: ValidityPeriod;
}

/** Arts. 343 e 346 (fatos geradores de 2026). A NT 2025.002 aplica a 2025 as mesmas alíquotas. */
const TEST_PERIOD: ValidityPeriod = { start: "2025-01-01", end: "2026-12-31" };
/** Fatos geradores do art. 343. As notas de 2025 seguem só a NT. */
const CONFIRMED_IBS_PERIOD: ValidityPeriod = { start: "2026-01-01", end: "2026-12-31" };
/** Arts. 344 e 347 (fatos geradores de 2027 e 2028). */
const TRANSITION_PERIOD: ValidityPeriod = { start: "2027-01-01", end: "2028-12-31" };

const IBS_TRANSITION: DatedRate = {
  rateScale4: 500,
  article: "art. 344",
  validity: TRANSITION_PERIOD,
};

/**
 * NT 2025.002 v1.62 (24/12/2026): em nota emitida até esta data, a SEFAZ aceita as alíquotas de
 * 2026 e as de 2027. Fontes: Observação 1 do cronograma; regras UB18-10 e UB37-10, exceção 4; e
 * UB56-20, exceção 7. A UB56-10, da CBS de 2026, não foi reescrita e ainda pede 0,9%.
 */
const LAST_DAY_ACCEPTING_2027_RATES: IsoDate = "2027-02-28";
/** Primeiro dia em que as alíquotas de 2027 são comparadas. */
const FIRST_DAY_WITH_2027_RATES: IsoDate = "2027-03-01";

/** Art. 347: a CBS é a alíquota de referência reduzida em 0,1 ponto percentual. */
const CBS_TRANSITION_DISCOUNT_SCALE4 = 1_000;

/**
 * Valores que a lei fixa em número. A CBS de 2027 e 2028 é calculada com a alíquota de referência
 * de packages/dados. O que depende de ato ainda não publicado (CBS de 2028 em diante e IBS a
 * partir de 2029) fica sem valor. As vigências de um mesmo tributo não se sobrepõem.
 */
const STATUTORY_RATES: Record<TaxSliceName, readonly DatedRate[]> = {
  gIBSUF: [{ rateScale4: 1_000, article: "art. 343", validity: TEST_PERIOD }, IBS_TRANSITION],
  gIBSMun: [{ rateScale4: 0, article: "art. 343", validity: TEST_PERIOD }, IBS_TRANSITION],
  gCBS: [{ rateScale4: 9_000, article: "art. 346", validity: TEST_PERIOD }],
};

function findCbsTransitionRate(issuedAt: IsoDate): Omit<StatutoryRate, "isConfirmed"> | null {
  const reference = isValidAtDate(TRANSITION_PERIOD, issuedAt)
    ? findCbsReference(issuedAt)
    : undefined;
  return reference === undefined
    ? null
    : {
        rateScale4: bpsToScale4(reference.referenceRateBps) - CBS_TRANSITION_DISCOUNT_SCALE4,
        article: "art. 347",
        act: findLegalActTitle(reference.sourceId),
      };
}

/** Alíquota da lei na data, ou null quando não há número a afirmar (inclusive no bimestre adiado). */
export function findStatutoryRate(name: TaxSliceName, issuedAt: IsoDate): StatutoryRate | null {
  if (isInPostponedPeriod(issuedAt)) {
    return null;
  }
  const fixedRate = STATUTORY_RATES[name].find((rate) => isValidAtDate(rate.validity, issuedAt));
  const rate = fixedRate ?? (name === "gCBS" ? findCbsTransitionRate(issuedAt) : null);
  if (rate === null) {
    return null;
  }
  if (name !== "gCBS") {
    return { ...rate, isConfirmed: isValidAtDate(CONFIRMED_IBS_PERIOD, issuedAt) };
  }
  const officialBps = findCbsRate(issuedAt)?.rateBps ?? null;
  return officialBps === null
    ? { ...rate, isConfirmed: false }
    : { ...rate, rateScale4: bpsToScale4(officialBps), isConfirmed: true };
}

/** Alíquota de 2027 que a NT manda aceitar na data, ou null fora do período de aceitação. */
export function findAccepted2027Rate(name: TaxSliceName, issuedAt: IsoDate): number | null {
  return issuedAt <= LAST_DAY_ACCEPTING_2027_RATES
    ? (findStatutoryRate(name, FIRST_DAY_WITH_2027_RATES)?.rateScale4 ?? null)
    : null;
}
