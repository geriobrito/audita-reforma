import { findCbsRate, findCbsReference, isValidAtDate } from "@audita-reforma/dados";
import type { IsoDate, ValidityPeriod } from "@audita-reforma/dados";
import { bpsToScale4 } from "../money.js";
import { findLegalActTitle } from "./legal-basis.js";
import { isInPostponedPeriod } from "./postponement.js";
import { PERIODS, isInPeriod } from "./registry/periods.js";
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

const IBS_TRANSITION: DatedRate = {
  rateScale4: 500,
  article: "art. 344",
  validity: PERIODS.transitionYears,
};

/** Art. 347: a CBS é a alíquota de referência reduzida em 0,1 ponto percentual. */
const CBS_TRANSITION_DISCOUNT_SCALE4 = 1_000;

/**
 * Valores que a lei fixa em número. A CBS de 2027 e 2028 é calculada com a alíquota de referência
 * de packages/dados. O que depende de ato ainda não publicado (CBS de 2028 em diante e IBS a
 * partir de 2029) fica sem valor. As vigências de um mesmo tributo não se sobrepõem.
 */
const STATUTORY_RATES: Record<TaxSliceName, readonly DatedRate[]> = {
  gIBSUF: [{ rateScale4: 1_000, article: "art. 343", validity: PERIODS.testRates }, IBS_TRANSITION],
  gIBSMun: [{ rateScale4: 0, article: "art. 343", validity: PERIODS.testRates }, IBS_TRANSITION],
  gCBS: [{ rateScale4: 9_000, article: "art. 346", validity: PERIODS.testRates }],
};

function findCbsTransitionRate(issuedAt: IsoDate): Omit<StatutoryRate, "isConfirmed"> | null {
  const reference = isInPeriod("transitionYears", issuedAt)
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
    return { ...rate, isConfirmed: isInPeriod("testYear", issuedAt) };
  }
  const officialBps = findCbsRate(issuedAt)?.rateBps ?? null;
  return officialBps === null
    ? { ...rate, isConfirmed: false }
    : { ...rate, rateScale4: bpsToScale4(officialBps), isConfirmed: true };
}

/**
 * Alíquota de 2027 que a NT manda aceitar na data, ou null fora do período de aceitação. A UB56-10,
 * da CBS de 2026, não foi reescrita com a aceitação e ainda pede 0,9%.
 */
export function findAccepted2027Rate(name: TaxSliceName, issuedAt: IsoDate): number | null {
  return isInPeriod("rateAcceptance", issuedAt)
    ? (findStatutoryRate(name, PERIODS.rates2027.start)?.rateScale4 ?? null)
    : null;
}
