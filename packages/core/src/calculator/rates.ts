import { findCbsRate } from "@audita-reforma/dados";
import type { IsoDate } from "@audita-reforma/dados";
import { NOMINAL_RATE_ARTICLES } from "../rules/legal-basis.js";
import { findAccepted2027Rate, findStatutoryRate } from "../rules/legal-rates.js";
import type { StatutoryRate } from "../rules/legal-rates.js";
import { isInPostponedPeriod } from "../rules/postponement.js";
import { SOURCES } from "../rules/registry/sources.js";
import { describeTable } from "./sources.js";
import type { Explanation } from "./types.js";

export interface CalculatorRates {
  readonly status: "found";
  readonly isEstimate: boolean;
  readonly cbsScale4: number;
  readonly ibsUfScale4: number;
  readonly ibsMunScale4: number;
  readonly sources: readonly string[];
}

const describeArticle = ({ article }: StatutoryRate): string =>
  NOMINAL_RATE_ARTICLES[article] ?? `LC 214/2025, ${article}`;

/**
 * No bimestre adiado, as alíquotas de 2027 são estimativa: o comunicado orienta a destacá-las, mas não
 * cria obrigação.
 */
function findEstimatedRates(date: IsoDate): CalculatorRates | null {
  const cbsScale4 = findAccepted2027Rate("gCBS", date);
  const ibsUfScale4 = findAccepted2027Rate("gIBSUF", date);
  const ibsMunScale4 = findAccepted2027Rate("gIBSMun", date);
  return cbsScale4 === null || ibsUfScale4 === null || ibsMunScale4 === null
    ? null
    : {
        status: "found",
        isEstimate: true,
        cbsScale4,
        ibsUfScale4,
        ibsMunScale4,
        sources: [
          `${SOURCES.jointNotice1223.title} (orienta destacar 10,4% de CBS e 0,1% de IBS em janeiro e fevereiro de 2027)`,
          `${SOURCES.stfAgreement.title}, ${SOURCES.stfAgreement.version}`,
        ],
      };
}

function explainMissingRates(date: IsoDate, isIbsKnown: boolean): Explanation {
  const year = date.slice(0, 4);
  return {
    reason: isIbsKnown
      ? `Ainda não há alíquota da CBS para ${year} nas fontes oficiais usadas aqui. Ela depende da alíquota de referência que o Senado Federal fixa.`
      : `Ainda não há alíquotas de IBS e CBS para ${year} nas fontes oficiais usadas aqui.`,
    sources: ["LC 214/2025, art. 349"],
  };
}

/** Alíquotas do núcleo na data, ou o motivo de não haver número. */
export function findCalculatorRates(
  date: IsoDate,
): CalculatorRates | ({ readonly status: "missing" } & Explanation) {
  if (isInPostponedPeriod(date)) {
    return (
      findEstimatedRates(date) ?? { status: "missing", ...explainMissingRates(date, false) }
    );
  }
  const cbs = findStatutoryRate("gCBS", date);
  const ibsUf = findStatutoryRate("gIBSUF", date);
  const ibsMun = findStatutoryRate("gIBSMun", date);
  if (cbs === null || ibsUf === null || ibsMun === null) {
    return {
      status: "missing",
      ...explainMissingRates(date, ibsUf !== null && ibsMun !== null),
    };
  }
  const hasTableRate = (findCbsRate(date)?.rateBps ?? null) !== null;
  return {
    status: "found",
    isEstimate: false,
    cbsScale4: cbs.rateScale4,
    ibsUfScale4: ibsUf.rateScale4,
    ibsMunScale4: ibsMun.rateScale4,
    sources: [
      describeArticle(cbs),
      ...(hasTableRate ? [describeTable("pCBS", "tabela de alíquotas da CBS")] : []),
      describeArticle(ibsUf),
    ],
  };
}
