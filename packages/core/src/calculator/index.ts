import { findClassTrib, findCst, isValidAtDate } from "@audita-reforma/dados";
import type { ClassTribEntry, CstEntry, IsoDate } from "@audita-reforma/dados";
import { formatIsoDateBr, toCalendarDate } from "../calendar-date.js";
import { MAX_MONEY_CENTS } from "../money.js";
import { TAX_ARTICLES } from "../rules/legal-basis.js";
import { findOfficialReductionScale4 } from "../rules/official-reduction.js";
import { isInPeriod } from "../rules/registry/periods.js";
import type { TaxSliceName } from "../rules/tax-slice.js";
import { findCalculatorRates } from "./rates.js";
import type { CalculatorRates } from "./rates.js";
import { explainRegime } from "./regime.js";
import { BASE_SOURCE, FORMULA_SOURCE, describeTable } from "./sources.js";
import { calculateTaxes } from "./taxes.js";
import { classifyCode, isSpecificRegime } from "./treatment.js";
import type {
  CalculatedTaxes,
  CalculatorInput,
  CalculatorResult,
  Explanation,
  NotCalculatedCause,
} from "./types.js";

const ESTIMATE_NOTICE =
  "Estimativa. O calendário de 2027 está em discussão no STF (ADIs 8.053 e 8.071): o acordo homologado mantém até 28/02/2027 o regime de 2026, sem cobrança, mas ainda depende de referendo do plenário. As alíquotas de 10,4% de CBS e 0,1% de IBS são as que o Comunicado Conjunto RFB/CGIBS de 23/12/2026 orienta destacar. O comunicado não cria obrigação.";
const TEST_YEAR_NOTICE =
  "Em 2026, o recolhimento é dispensado para quem cumpre as obrigações acessórias (LC 214/2025, art. 348, § 1º).";
const SIMPLES_BASE_NOTICE =
  "O ICMS e o ISS do optante pelo Simples Nacional são pagos no DAS, e não foi localizada orientação oficial sobre quanto excluir da base. O cálculo usa só o valor que você informou como fora da base.";
const SIMPLES_OPTION_SOURCE =
  "LC 214/2025, art. 41, § 3º (Simples Nacional com opção pelo regime regular)";
const SPECIFIC_REGIME_NOTICE =
  "Este código é de regime específico, que pode ter base de cálculo própria na LC 214/2025. Confira a base antes de usar o resultado.";

const SPECIFIC_REGIME_2026_SOURCE =
  'LC 214/2025, art. 348, III, "b" (fatos geradores de 2026: as alíquotas dos arts. 343 e 346 valem também para os regimes específicos, com as bases de cálculo deles)';

const invalid = (field: keyof CalculatorInput, reason: string): CalculatorResult => ({
  status: "invalid",
  field,
  reason,
});

const notCalculated = (
  cause: NotCalculatedCause,
  { reason, sources }: Explanation,
): CalculatorResult => ({ status: "notCalculated", cause, reason, sources });

const isMoney = (cents: number): boolean =>
  Number.isInteger(cents) && cents >= 0 && cents <= MAX_MONEY_CENTS;

function listCodeSources({ legalBasis }: ClassTribEntry): readonly string[] {
  const article = legalBasis.lc214Article?.trim();
  return [
    describeTable("cClassTrib", "tabela de cClassTrib"),
    ...(article ? [`LC 214/2025, ${article}`] : []),
  ];
}

function listReductionSources(
  cst: CstEntry,
  classTrib: ClassTribEntry,
  date: IsoDate,
  isEstimate: boolean,
): readonly string[] {
  if (!cst.flags.rateReduction) {
    return [];
  }
  if (isInPeriod("testYear", date)) {
    return [
      TAX_ARTICLES.reduction,
      isSpecificRegime(classTrib) ? SPECIFIC_REGIME_2026_SOURCE : TAX_ARTICLES.reduction2026,
    ];
  }
  return isEstimate || !isInPeriod("transitionYears", date)
    ? [TAX_ARTICLES.reduction]
    : [TAX_ARTICLES.reduction, TAX_ARTICLES.cbsReduction2027, TAX_ARTICLES.ibsReduction2027];
}

function applyRates(
  baseCents: number,
  rates: CalculatorRates,
  cst: CstEntry,
  classTrib: ClassTribEntry,
): CalculatedTaxes {
  const getTerms = (name: TaxSliceName, nominalRateScale4: number) => ({
    nominalRateScale4,
    reductionScale4: findOfficialReductionScale4(name, cst, classTrib) ?? 0,
  });
  return calculateTaxes(baseCents, {
    cbs: getTerms("gCBS", rates.cbsScale4),
    ibsUf: getTerms("gIBSUF", rates.ibsUfScale4),
    ibsMun: getTerms("gIBSMun", rates.ibsMunScale4),
  });
}

function calculateCode(
  { regime, operationCents, excludedCents }: CalculatorInput,
  date: IsoDate,
  cst: CstEntry,
  classTrib: ClassTribEntry,
): CalculatorResult {
  const codeSources = listCodeSources(classTrib);
  if (!isValidAtDate(cst.validity, date) || !isValidAtDate(classTrib.validity, date)) {
    return notCalculated("codeNotInForce", {
      reason: `O cClassTrib ${classTrib.code} está fora de vigência em ${formatIsoDateBr(date)}, conforme a tabela oficial.`,
      sources: codeSources,
    });
  }
  const treatment = classifyCode(cst, classTrib);
  if (treatment.kind === "notCovered") {
    return notCalculated("codeNotCovered", {
      reason: treatment.reason,
      sources: [...codeSources, ...treatment.sources],
    });
  }
  if (treatment.kind === "untaxed") {
    return {
      status: "untaxed",
      reason: `Não há IBS nem CBS a calcular: o CST ${cst.code} é de ${cst.description.toLowerCase()}.`,
      sources: codeSources,
    };
  }
  const rates = findCalculatorRates(date);
  if (rates.status === "missing") {
    return notCalculated("missingRate", rates);
  }
  if (!isMoney(operationCents)) {
    return invalid("operationCents", "Informe um valor da operação válido.");
  }
  if (!isMoney(excludedCents)) {
    return invalid("excludedCents", "Informe um valor fora da base válido.");
  }
  if (excludedCents > operationCents) {
    return invalid(
      "excludedCents",
      "Os valores fora da base não podem ser maiores que o valor da operação.",
    );
  }

  const baseCents = operationCents - excludedCents;
  const taxes = applyRates(baseCents, rates, cst, classTrib);
  const hasRate = [taxes.cbs, taxes.ibsUf, taxes.ibsMun].some(
    ({ effectiveRateScale4 }) => effectiveRateScale4 > 0,
  );
  return {
    status: "calculated",
    isEstimate: rates.isEstimate,
    baseCents,
    ...taxes,
    notices: [
      ...(rates.isEstimate ? [ESTIMATE_NOTICE] : []),
      ...(isInPeriod("testYear", date) ? [TEST_YEAR_NOTICE] : []),
      ...(regime === "simplesRegular" ? [SIMPLES_BASE_NOTICE] : []),
      ...(hasRate && isSpecificRegime(classTrib) ? [SPECIFIC_REGIME_NOTICE] : []),
    ],
    sources: [
      BASE_SOURCE,
      ...rates.sources,
      ...listReductionSources(cst, classTrib, date, rates.isEstimate),
      ...(regime === "simplesRegular" ? [SIMPLES_OPTION_SOURCE] : []),
      ...codeSources,
      FORMULA_SOURCE,
    ],
  };
}

/**
 * Simula o IBS e a CBS de uma operação com as alíquotas, as datas e as tabelas que o auditor já usa.
 * Nunca lança exceção por causa da entrada: o que não dá para calcular sai com o motivo. As fontes e
 * as decisões estão em docs/fontes-calculadora.md.
 */
export function calculateIbsCbs(input: CalculatorInput): CalculatorResult {
  const date = toCalendarDate(input.date);
  if (date === null) {
    return invalid("date", "Informe uma data que exista no calendário.");
  }
  if (!isInPeriod("lawEffective", date)) {
    return notCalculated("beforeLaw", {
      reason: "O IBS e a CBS só existem para operações a partir de 01/01/2026.",
      sources: ["LC 214/2025, art. 544, VI"],
    });
  }
  // A resposta do regime não depende do código nem do valor.
  const regime = explainRegime(input.regime, date);
  if (regime !== null) {
    return notCalculated("regime", regime);
  }
  const classTrib = findClassTrib(input.classTribCode);
  const cst = classTrib && findCst(classTrib.cst);
  return classTrib && cst
    ? calculateCode(input, date, cst, classTrib)
    : invalid("classTribCode", "Escolha um cClassTrib da tabela oficial.");
}
