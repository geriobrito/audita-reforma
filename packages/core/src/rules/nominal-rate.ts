import { findCbsReference } from "@audita-reforma/dados";
import type { IsoDate } from "@audita-reforma/dados";
import { bpsToScale4, formatRateScale4Percent } from "../money.js";
import type {
  AuditNotice,
  ParsedIbsCbsDetails,
  ParsedNfe,
  ParsedNfeDocumentMeta,
  ParsedNfeItem,
} from "../types.js";
import { findLegalActTitle } from "./legal-basis.js";
import { findStatutoryRate } from "./legal-rates.js";
import { POSTPONED_RATES_MESSAGE, isInPostponedPeriod } from "./postponement.js";
import { buildTaxSliceContext, getTaxSlice } from "./tax-slice.js";
import type { NtValidation, TaxSliceName } from "./tax-slice.js";

type RateTag = "pIBSUF" | "pIBSMun" | "pCBS";

/** Alíquota que o item deveria informar, na escala inteira 10^-4, e de onde ela vem. */
interface LegalRate {
  readonly rateScale4: number;
  readonly source: string;
}

interface SliceRates {
  readonly name: TaxSliceName;
  readonly tag: RateTag;
  readonly validation: NtValidation;
}

const SLICE_RATES: readonly SliceRates[] = [
  {
    name: "gIBSUF",
    tag: "pIBSUF",
    validation: { rejection: "1026", rule: "UB18-10" },
  },
  {
    name: "gIBSMun",
    tag: "pIBSMun",
    validation: { rejection: "1036", rule: "UB37-10" },
  },
  {
    name: "gCBS",
    tag: "pCBS",
    validation: { rejection: "1037", rule: "UB56-10" },
  },
];

/** A CBS tem uma regra até 2026 (UB56-10) e outra a partir de 2027 (UB56-20), com a mesma rejeição. */
const CBS_VALIDATION_FROM_2027: NtValidation = { rejection: "1037", rule: "UB56-20" };

function getValidation(rates: SliceRates, year: string): NtValidation {
  return rates.tag === "pCBS" && year >= "2027" ? CBS_VALIDATION_FROM_2027 : rates.validation;
}

const ZERO_FOR_REGULAR_TAXATION: LegalRate = {
  rateScale4: 0,
  source: "o cClassTrib exige tributação regular, e a alíquota do item deve ser zero",
};
const ZERO_FOR_INCENTIVIZED_AREA: LegalRate = {
  rateScale4: 0,
  source: "com o grupo gALCZFMCBS, a alíquota do item deve ser zero",
};

/** Alíquota que se aplica ao item, ou null quando esta versão não tem como determiná-la. */
function findLegalRate(
  rates: SliceRates,
  details: ParsedIbsCbsDetails,
  document: ParsedNfeDocumentMeta,
  isRegularTaxation: boolean,
  issuedAt: IsoDate,
): LegalRate | null {
  if (isRegularTaxation) {
    return ZERO_FOR_REGULAR_TAXATION;
  }
  if (isInPostponedPeriod(issuedAt)) {
    return null;
  }
  const year = issuedAt.slice(0, 4);
  if (rates.tag === "pCBS" && details.hasCbsAlcZfm && year >= "2027") {
    return ZERO_FOR_INCENTIVIZED_AREA;
  }
  // Compra governamental a partir de 2027: a LC 214/2025, art. 473, e a NT (UB18-20 e UB37-20)
  // somam alíquotas diferentes para o ente comprador. Sem fonte única, não há valor a comparar.
  if (document.govPurchase !== null && year >= "2027") {
    return null;
  }
  const statutory = findStatutoryRate(rates.name, issuedAt);
  return statutory === null
    ? null
    : {
        rateScale4: statutory.rateScale4,
        source: `LC 214/2025, ${statutory.article}${statutory.act ? `, com a ${statutory.act}` : ""}`,
      };
}

/**
 * NT 2025.002 v1.61: notas em que a SEFAZ não confere a alíquota contra a do ano de emissão. Até
 * 2026, a regra da CBS (UB56-10) dispensa menos casos que as do IBS; a partir de 2027 (UB56-20),
 * dispensa os mesmos, além do Simples Nacional com excesso de sublimite.
 */
function isExemptFromRateValidation(
  tag: RateTag,
  document: ParsedNfeDocumentMeta,
  year: string,
): boolean {
  const creditNoteType = document.creditNoteType ?? "";
  const debitNoteType = document.debitNoteType ?? "";
  if (tag === "pCBS") {
    const issuer = document.issuer;
    if (issuer?.taxRegimeCode === "2" && (issuer.ibsCbsRegimeType ?? null) === null) {
      return true;
    }
    if (year < "2027") {
      return creditNoteType === "04";
    }
  }
  return (
    document.issuePurpose === "2" ||
    document.issuePurpose === "4" ||
    ["01", "03", "04", "06"].includes(creditNoteType) ||
    ["04", "09"].includes(debitNoteType)
  );
}

function buildRateNotice(
  item: ParsedNfeItem,
  rates: SliceRates,
  ofTax: string,
  declaredScale4: number,
  legal: LegalRate,
  document: ParsedNfeDocumentMeta,
  year: string,
): AuditNotice {
  const { rejection, rule } = getValidation(rates, year);
  const consequence = isExemptFromRateValidation(rates.tag, document, year)
    ? `A regra ${rule} da NT 2025.002 não se aplica a esta finalidade ou regime: confira a alíquota com a nota de origem ou com o regime do emitente.`
    : `Confira: a SEFAZ pode rejeitar a nota (rejeição ${rejection}, NT 2025.002 v1.61, regra ${rule}).`;
  return {
    code: "NOT_CHECKED",
    itemNumber: item.itemNumber,
    group: rates.tag,
    message: `Item ${item.itemNumber}: alíquota nominal ${ofTax} (${formatRateScale4Percent(declaredScale4)}) diferente da prevista (${formatRateScale4Percent(legal.rateScale4)}: ${legal.source}). ${consequence} O valor do imposto foi calculado com a alíquota informada na nota.`,
  };
}

/**
 * Compara o redutor de compra governamental com o que o Senado fixou para o exercício. É aviso, e
 * não erro, porque a nota não informa se a compra está nas exceções do art. 472.
 */
function evaluateGovPurchaseReduction(nfe: ParsedNfe, issuedAt: IsoDate): readonly AuditNotice[] {
  const { govPurchase } = nfe.document;
  const reference = findCbsReference(issuedAt);
  if (
    govPurchase === null ||
    reference === undefined ||
    isInPostponedPeriod(issuedAt) ||
    !nfe.items.some((item) => item.ibsCbs?.details)
  ) {
    return [];
  }
  const expectedScale4 = bpsToScale4(reference.govPurchaseReductionBps);
  if (govPurchase.reductionRateScale4 === expectedScale4) {
    return [];
  }
  return [
    {
      code: "NOT_CHECKED",
      itemNumber: null,
      group: "pRedutor",
      message: `Redutor de compra governamental (${formatRateScale4Percent(govPurchase.reductionRateScale4)}) diferente do fixado para ${issuedAt.slice(0, 4)} (${formatRateScale4Percent(expectedScale4)}: ${findLegalActTitle(reference.sourceId)}, art. 2º). Confira se a compra está nas exceções do art. 472, parágrafo único, da LC 214/2025 ou se a nota repete o redutor da nota de origem. Os valores foram calculados com o redutor informado na nota.`,
    },
  ];
}

/**
 * Compara as alíquotas nominais com as que a lei fixa em número. É aviso, e não erro, enquanto a
 * tabela oficial de alíquotas (IT 2026.002) não estiver em packages/dados. O que não tem valor a comparar gera
 * um único aviso por nota.
 */
export function evaluateNominalRates(
  nfe: ParsedNfe,
  issuedAt: IsoDate | null,
): readonly AuditNotice[] {
  // Sem data válida não há ano de referência; o aviso de dhEmi já cobre a nota.
  if (issuedAt === null) {
    return [];
  }
  const year = issuedAt.slice(0, 4);
  const notices: AuditNotice[] = [...evaluateGovPurchaseReduction(nfe, issuedAt)];
  const unknownTags = new Set<RateTag>();

  for (const item of nfe.items) {
    const details = item.ibsCbs?.details;
    if (!details) {
      continue;
    }
    for (const rates of SLICE_RATES) {
      const { cst, classTrib, ofTax } = buildTaxSliceContext(
        item,
        rates.name,
        nfe.document,
      );
      // Código inválido (CR002, CR003) ou que não admite gIBSCBS (CR001) já é erro no item.
      if (cst === null || classTrib === null || !cst.flags.requiresTaxation) {
        continue;
      }
      const legal = findLegalRate(
        rates,
        details,
        nfe.document,
        classTrib.flags.regularTaxation,
        issuedAt,
      );
      if (legal === null) {
        unknownTags.add(rates.tag);
        continue;
      }
      const declaredScale4 = getTaxSlice(details, rates.name).nominalRateScale4;
      // NT 2025.002, regras UB56-10 e UB56-20, exceções 3 e 5: nesses casos a CBS pode ser zero.
      const isAllowedZero =
        rates.tag === "pCBS" &&
        declaredScale4 === 0 &&
        (details.hasCbsAlcZfm || details.hasCbsTransition408);
      if (declaredScale4 !== legal.rateScale4 && !isAllowedZero) {
        notices.push(buildRateNotice(item, rates, ofTax, declaredScale4, legal, nfe.document, year));
      }
    }
  }

  if (unknownTags.size > 0 && isInPostponedPeriod(issuedAt)) {
    notices.push({
      code: "NOT_CHECKED",
      itemNumber: null,
      group: "pCBS",
      message: POSTPONED_RATES_MESSAGE,
    });
  } else if (unknownTags.size > 0) {
    const isCbsUnknown = unknownTags.has("pCBS");
    const isIbsUnknown = unknownTags.has("pIBSUF") || unknownTags.has("pIBSMun");
    const taxes = [isIbsUnknown ? "do IBS" : null, isCbsUnknown ? "da CBS" : null]
      .filter((label) => label !== null)
      .join(" e ");
    // LC 214/2025, art. 473: na compra governamental, a alíquota se concentra no ente comprador.
    const govPurchaseNote =
      nfe.document.govPurchase !== null && year >= "2027"
        ? " Em compra governamental, a alíquota se concentra no ente comprador e vai a zero nos demais (LC 214/2025, art. 473), o que esta versão também não confere."
        : "";
    notices.push({
      code: "NOT_CHECKED",
      itemNumber: null,
      group: isCbsUnknown ? "pCBS" : "pIBSUF",
      message: `Alíquota nominal ${taxes} não conferida: esta versão ainda não tem a tabela oficial de alíquotas para esta nota, emitida em ${year}. Os valores foram calculados com as alíquotas informadas na nota.${govPurchaseNote}`,
    });
  }
  return notices;
}
