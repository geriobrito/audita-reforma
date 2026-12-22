import type { IsoDate } from "@audita-reforma/dados";
import { formatRateScale4Percent } from "../money.js";
import type {
  AuditNotice,
  ParsedIbsCbsDetails,
  ParsedNfe,
  ParsedNfeDocumentMeta,
  ParsedNfeItem,
  ParsedTaxSlice,
} from "../types.js";
import { buildTaxSliceContext } from "./tax-slice.js";
import type { NtValidation, TaxSliceName } from "./tax-slice.js";

type RateTag = "pIBSUF" | "pIBSMun" | "pCBS";

/** Alíquota fixada em lei, na escala inteira 10^-4, com o dispositivo que a fixa. */
interface LegalRate {
  readonly rateScale4: number;
  readonly source: string;
}

interface SliceRates {
  readonly name: TaxSliceName;
  readonly tag: RateTag;
  readonly getSlice: (details: ParsedIbsCbsDetails) => ParsedTaxSlice;
  readonly validation: NtValidation;
  /** Alíquota legal por ano de emissão; ano ausente é ano que esta versão não confere. */
  readonly byYear: Readonly<Record<string, LegalRate>>;
}

const IBS_UF_TEST = { rateScale4: 1_000, source: "LC 214/2025, art. 343" };
const IBS_MUN_TEST = { rateScale4: 0, source: "LC 214/2025, art. 343" };
const IBS_TRANSITION = { rateScale4: 500, source: "LC 214/2025, art. 344" };
const CBS_TEST = { rateScale4: 9_000, source: "LC 214/2025, art. 346" };

/**
 * Só os valores que a lei fixa em número. A CBS a partir de 2027 e o IBS a partir de 2029 dependem
 * de alíquota de referência publicada à parte e ficam sem valor até a tabela oficial (IT 2026.002)
 * entrar em packages/dados. A NT 2025.002 aplica a 2025 as mesmas alíquotas de 2026.
 */
const SLICE_RATES: readonly SliceRates[] = [
  {
    name: "gIBSUF",
    tag: "pIBSUF",
    getSlice: (details) => details.ibsUf,
    validation: { rejection: "1026", rule: "UB18-10" },
    byYear: {
      "2025": IBS_UF_TEST,
      "2026": IBS_UF_TEST,
      "2027": IBS_TRANSITION,
      "2028": IBS_TRANSITION,
    },
  },
  {
    name: "gIBSMun",
    tag: "pIBSMun",
    getSlice: (details) => details.ibsMun,
    validation: { rejection: "1036", rule: "UB37-10" },
    byYear: {
      "2025": IBS_MUN_TEST,
      "2026": IBS_MUN_TEST,
      "2027": IBS_TRANSITION,
      "2028": IBS_TRANSITION,
    },
  },
  {
    name: "gCBS",
    tag: "pCBS",
    getSlice: (details) => details.cbs,
    validation: { rejection: "1037", rule: "UB56-10" },
    byYear: { "2025": CBS_TEST, "2026": CBS_TEST },
  },
];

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
  year: string,
): LegalRate | null {
  if (isRegularTaxation) {
    return ZERO_FOR_REGULAR_TAXATION;
  }
  if (rates.tag === "pCBS" && details.hasCbsAlcZfm && year >= "2027") {
    return ZERO_FOR_INCENTIVIZED_AREA;
  }
  // Compra governamental a partir de 2027: a LC 214/2025, art. 473, e a NT (UB18-20 e UB37-20)
  // somam alíquotas diferentes para o ente comprador. Sem fonte única, não há valor a comparar.
  if (document.govPurchase !== null && year >= "2027") {
    return null;
  }
  return rates.byYear[year] ?? null;
}

/** NT 2025.002 v1.61: notas em que a SEFAZ não confere a alíquota contra a do ano de emissão. */
function isExemptFromRateValidation(tag: RateTag, document: ParsedNfeDocumentMeta): boolean {
  const creditNoteType = document.creditNoteType ?? "";
  const debitNoteType = document.debitNoteType ?? "";
  if (tag === "pCBS") {
    const issuer = document.issuer;
    return (
      creditNoteType === "04" ||
      (issuer?.taxRegimeCode === "2" && (issuer.ibsCbsRegimeType ?? null) === null)
    );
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
): AuditNotice {
  const { rejection, rule } = rates.validation;
  const consequence = isExemptFromRateValidation(rates.tag, document)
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
 * Compara as alíquotas nominais com as que a lei fixa em número. É aviso, e não erro, enquanto a
 * tabela oficial de alíquotas não estiver em packages/dados. O que não tem valor a comparar gera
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
  const notices: AuditNotice[] = [];
  const unknownTags = new Set<RateTag>();

  for (const item of nfe.items) {
    const details = item.ibsCbs?.details;
    if (!details) {
      continue;
    }
    for (const rates of SLICE_RATES) {
      const { cst, classTrib, ofTax } = buildTaxSliceContext(item, rates.name);
      // Código inválido (CR002, CR003) ou que não admite gIBSCBS (CR001) já é erro no item.
      if (cst === null || classTrib === null || !cst.flags.requiresTaxation) {
        continue;
      }
      const legal = findLegalRate(
        rates,
        details,
        nfe.document,
        classTrib.flags.regularTaxation,
        year,
      );
      if (legal === null) {
        unknownTags.add(rates.tag);
        continue;
      }
      const declaredScale4 = rates.getSlice(details).nominalRateScale4;
      // NT 2025.002, regra UB56-10, exceções 3 e 5: nesses casos a CBS pode ser zero.
      const isAllowedZero =
        rates.tag === "pCBS" &&
        declaredScale4 === 0 &&
        (details.hasCbsAlcZfm || details.hasCbsTransition408);
      if (declaredScale4 !== legal.rateScale4 && !isAllowedZero) {
        notices.push(buildRateNotice(item, rates, ofTax, declaredScale4, legal, nfe.document));
      }
    }
  }

  if (unknownTags.size > 0) {
    const isCbsUnknown = unknownTags.has("pCBS");
    const isIbsUnknown = unknownTags.has("pIBSUF") || unknownTags.has("pIBSMun");
    const taxes = [isIbsUnknown ? "do IBS" : null, isCbsUnknown ? "da CBS" : null]
      .filter((label) => label !== null)
      .join(" e ");
    notices.push({
      code: "NOT_CHECKED",
      itemNumber: null,
      group: isCbsUnknown ? "pCBS" : "pIBSUF",
      message: `Alíquota nominal ${taxes} não conferida: esta versão ainda não tem a tabela oficial de alíquotas para esta nota, emitida em ${year}. Os valores foram calculados com as alíquotas informadas na nota.`,
    });
  }
  return notices;
}
