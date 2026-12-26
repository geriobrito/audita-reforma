import { findCbsReference } from "@audita-reforma/dados";
import type { IsoDate } from "@audita-reforma/dados";
import { toCalendarDate } from "../calendar-date.js";
import { bpsToScale4, formatRateScale4Percent } from "../money.js";
import type {
  AuditFinding,
  AuditNotice,
  ParsedIbsCbsDetails,
  ParsedNfe,
  ParsedNfeDocumentMeta,
} from "../types.js";
import { FINDING_ACTIONS, NOTICE_ACTIONS } from "./actions.js";
import { buildCr007LegalBasis, findLegalActTitle } from "./legal-basis.js";
import { findAccepted2027Rate, findStatutoryRate } from "./legal-rates.js";
import type { StatutoryRate } from "./legal-rates.js";
import { POSTPONED_RATES_MESSAGE, isInPostponedPeriod } from "./postponement.js";
import { createFinding, createNotice } from "./registry/create.js";
import type { NoticeId } from "./registry/create.js";
import type { NfeFindingId } from "./registry/nfe-findings.js";
import { ntRule } from "./registry/nt-rules.js";
import type { NtValidation } from "./registry/nt-rules.js";
import { isInPeriod } from "./registry/periods.js";
import { sefazRejection } from "./registry/rejections.js";
import { getSimplesModality, getSimplesPeriod, isOrdinarySupply } from "./simples-regime.js";
import { buildTaxSliceContext, getTaxSlice } from "./tax-slice.js";
import type { TaxSliceContext, TaxSliceName } from "./tax-slice.js";

type RateTag = "pIBSUF" | "pIBSMun" | "pCBS";

/** Alíquota que o item deveria informar, na escala inteira 10^-4, e de onde ela vem. */
interface LegalRate {
  readonly rateScale4: number;
  readonly source: string;
  /** Artigo da LC 214/2025 que fixa a alíquota; null quando a NT exige zero. */
  readonly article: string | null;
  /** A divergência é erro, e não aviso, quando nada na nota dispensa a conferência. */
  readonly isConfirmed: boolean;
}

interface SliceRates {
  readonly name: TaxSliceName;
  readonly tag: RateTag;
  readonly validation: NtValidation;
}

const SLICE_RATES: readonly SliceRates[] = [
  { name: "gIBSUF", tag: "pIBSUF", validation: ntRule("UB18-10") },
  { name: "gIBSMun", tag: "pIBSMun", validation: ntRule("UB37-10") },
  { name: "gCBS", tag: "pCBS", validation: ntRule("UB56-10") },
];

/** Compra governamental em 2027 e 2028: ente que recebe a alíquota (tpEnteGov 1 a 4). */
type GovBuyer = "União" | "Estado" | "Distrito Federal" | "Município";
const GOV_BUYERS: Readonly<Record<string, GovBuyer>> = {
  "1": "União",
  "2": "Estado",
  "3": "Distrito Federal",
  "4": "Município",
};
const GOV_IBS_VALIDATIONS: Partial<Record<RateTag, NtValidation>> = {
  pIBSUF: ntRule("UB18-20"),
  pIBSMun: ntRule("UB37-20"),
};

/** Compra governamental em período no qual a alíquota se concentra no ente comprador. */
function isConcentratedPurchase(document: ParsedNfeDocumentMeta, issuedAt: IsoDate): boolean {
  return document.govPurchase !== null && isInPeriod("since2027", issuedAt);
}

function findGovBuyer(document: ParsedNfeDocumentMeta): GovBuyer | undefined {
  return GOV_BUYERS[document.govPurchase?.entityType ?? ""];
}

/** A CBS tem uma regra até 2026 (UB56-10) e outra a partir de 2027 (UB56-20), com a mesma rejeição. */
const CBS_VALIDATION_FROM_2027: NtValidation = ntRule("UB56-20");

function getValidation(
  rates: SliceRates,
  document: ParsedNfeDocumentMeta,
  issuedAt: IsoDate,
): NtValidation {
  const govValidation = GOV_IBS_VALIDATIONS[rates.tag];
  if (govValidation && isConcentratedPurchase(document, issuedAt)) {
    return govValidation;
  }
  return rates.tag === "pCBS" && isInPeriod("since2027", issuedAt)
    ? CBS_VALIDATION_FROM_2027
    : rates.validation;
}

const ZERO_FOR_REGULAR_TAXATION: Omit<LegalRate, "isConfirmed"> = {
  rateScale4: 0,
  article: null,
  source: "o cClassTrib exige tributação regular, e a alíquota do item deve ser zero",
};
const ZERO_FOR_INCENTIVIZED_AREA: LegalRate = {
  rateScale4: 0,
  article: null,
  isConfirmed: false,
  source: "com o grupo gALCZFMCBS, a alíquota do item deve ser zero",
};

function describeStatutorySource({ article, act }: StatutoryRate): string {
  return `LC 214/2025, ${article}${act ? `, com a ${act}` : ""}`;
}

/**
 * Compra governamental de 2027 e 2028 (LC 214/2025, arts. 372 e 473; NT, regras UB18-20, UB37-20
 * e UB56-20): o IBS vai todo para o ente comprador, e a CBS só muda na compra da União, em que
 * recebe a soma. É sempre aviso, porque a nota não informa se a compra está na exceção do
 * art. 473, § 2º. Consórcio público e Comitê Gestor ficam sem comparação: a lei (art. 473, §§ 4º
 * e 6º) os equipara ao Município, e a NT mantém neles a alíquota comum.
 */
function findGovPurchaseRate(
  rates: SliceRates,
  buyer: GovBuyer | undefined,
  issuedAt: IsoDate,
): LegalRate | null {
  const ibsUf = findStatutoryRate("gIBSUF", issuedAt);
  const ibsMun = findStatutoryRate("gIBSMun", issuedAt);
  if (buyer === undefined || ibsUf === null || ibsMun === null) {
    return null;
  }
  const ibsScale4 = ibsUf.rateScale4 + ibsMun.rateScale4;
  const purchase = `em compra ${buyer === "União" ? "da" : "de"} ${buyer}`;
  if (rates.tag === "pCBS") {
    const cbs = findStatutoryRate("gCBS", issuedAt);
    if (cbs === null) {
      return null;
    }
    return {
      rateScale4: cbs.rateScale4 + (buyer === "União" ? ibsScale4 : 0),
      source:
        buyer === "União"
          ? `${describeStatutorySource(cbs)}, mais o IBS de ${formatRateScale4Percent(ibsScale4)} (arts. 344, 372 e 473), ${purchase}`
          : `${describeStatutorySource(cbs)}, ${purchase}`,
      article: cbs.article,
      isConfirmed: false,
    };
  }
  const isBuyerShare =
    rates.tag === "pIBSMun"
      ? buyer === "Município"
      : buyer === "Estado" || buyer === "Distrito Federal";
  return {
    rateScale4: isBuyerShare ? ibsScale4 : 0,
    source: `LC 214/2025, arts. 344, 372 e 473, ${purchase}`,
    article: ibsUf.article,
    isConfirmed: false,
  };
}

/** Alíquota que se aplica ao item, ou null quando esta versão não tem como determiná-la. */
function findLegalRate(
  rates: SliceRates,
  details: ParsedIbsCbsDetails,
  document: ParsedNfeDocumentMeta,
  isRegularTaxation: boolean,
  issuedAt: IsoDate,
): LegalRate | null {
  if (isRegularTaxation) {
    return { ...ZERO_FOR_REGULAR_TAXATION, isConfirmed: isInPeriod("testYear", issuedAt) };
  }
  if (isInPostponedPeriod(issuedAt)) {
    return null;
  }
  if (rates.tag === "pCBS" && details.hasCbsAlcZfm && isInPeriod("since2027", issuedAt)) {
    return ZERO_FOR_INCENTIVIZED_AREA;
  }
  if (isConcentratedPurchase(document, issuedAt)) {
    return findGovPurchaseRate(rates, findGovBuyer(document), issuedAt);
  }
  const statutory = findStatutoryRate(rates.name, issuedAt);
  return statutory === null
    ? null
    : {
        rateScale4: statutory.rateScale4,
        source: describeStatutorySource(statutory),
        article: statutory.article,
        isConfirmed: statutory.isConfirmed,
      };
}

/**
 * NT 2025.002 v1.62: notas em que a SEFAZ não confere a alíquota contra a do ano de emissão. Até
 * 2026, a regra da CBS (UB56-10) dispensa menos casos que as do IBS; a partir de 2027 (UB56-20),
 * dispensa os mesmos, além do Simples Nacional com excesso de sublimite.
 */
function isExemptFromRateValidation(
  tag: RateTag,
  document: ParsedNfeDocumentMeta,
  issuedAt: IsoDate,
): boolean {
  const creditNoteType = document.creditNoteType ?? "";
  const debitNoteType = document.debitNoteType ?? "";
  if (tag === "pCBS") {
    const issuer = document.issuer;
    if (issuer?.taxRegimeCode === "2" && (issuer.ibsCbsRegimeType ?? null) === null) {
      return true;
    }
    if (!isInPeriod("since2027", issuedAt)) {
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

/** Alíquota do item diferente da que a lei, a tabela oficial ou a NT determinam. */
interface RateMismatch {
  readonly context: TaxSliceContext;
  readonly rates: SliceRates;
  readonly declaredScale4: number;
  readonly legal: LegalRate;
  readonly document: ParsedNfeDocumentMeta;
  readonly issuedAt: IsoDate;
}

/**
 * A nota traz a alíquota de 2027 no período em que a NT aceita as dos dois anos. A tributação
 * regular fica de fora: a alíquota do item continua tendo de ser zero (exceção 1 das regras).
 */
function isAccepted2027Rate({ context, rates, declaredScale4, issuedAt }: RateMismatch): boolean {
  return (
    context.classTrib?.flags.regularTaxation !== true &&
    declaredScale4 === findAccepted2027Rate(rates.name, issuedAt)
  );
}

/**
 * É erro só quando a alíquota está confirmada e nada dispensa a conferência. Até 28/02/2027, a NT
 * aceita também as alíquotas de 2027. Código da tabela oficial "Sem alíquota" que não é de
 * tributação regular não tem alíquota inequívoca.
 */
function isRateError(mismatch: RateMismatch): boolean {
  const { context, rates, legal, document, issuedAt } = mismatch;
  const isRateTypeKnown =
    context.classTrib?.rateType === "Padrão" || context.classTrib?.flags.regularTaxation === true;
  return (
    legal.isConfirmed &&
    isRateTypeKnown &&
    document.environmentType !== "2" &&
    !isAccepted2027Rate(mismatch) &&
    !isExemptFromRateValidation(rates.tag, document, issuedAt)
  );
}

function describeMismatch({ context, declaredScale4, legal }: RateMismatch): string {
  return `Item ${context.itemNumber}: alíquota nominal ${context.ofTax} (${formatRateScale4Percent(declaredScale4)}) diferente da prevista (${formatRateScale4Percent(legal.rateScale4)}: ${legal.source}).`;
}

const GOV_PURCHASE_EXCEPTION =
  " Se a compra foi presencial e com dispensa de licitação, a alíquota não se concentra no ente comprador (LC 214/2025, art. 473, § 2º), e a nota não traz essa informação.";
const DECLARED_RATE_USED = "O valor do imposto foi calculado com a alíquota informada na nota.";

function getRateFindingId({ rates, legal, issuedAt }: RateMismatch): NfeFindingId {
  if (legal.article === null) {
    return "CR007.regularTaxation";
  }
  return rates.tag === "pCBS" && isInPeriod("since2027", issuedAt)
    ? "CR007.pCBS2027"
    : `CR007.${rates.tag}`;
}

function buildRateFinding(mismatch: RateMismatch): AuditFinding {
  const { context, rates, declaredScale4, legal, document, issuedAt } = mismatch;
  const validation = getValidation(rates, document, issuedAt);
  return createFinding(getRateFindingId(mismatch), {
    issuedAt,
    itemNumber: context.itemNumber,
    field: `IBSCBS.gIBSCBS.${rates.name}.${rates.tag}`,
    message: `${describeMismatch(mismatch)} ${DECLARED_RATE_USED}`,
    expected: formatRateScale4Percent(legal.rateScale4),
    found: formatRateScale4Percent(declaredScale4),
    legalBasis: buildCr007LegalBasis({
      tax: rates.tag === "pCBS" ? "CBS" : "IBS",
      article: legal.article,
      rule: validation.rule,
    }),
    action: FINDING_ACTIONS.wrongNominalRate(
      context.ofTax,
      rates.tag,
      legal.rateScale4,
      legal.article !== null ? legal.source : null,
    ),
    rejection: sefazRejection(validation, issuedAt),
  });
}

/** Onde a NT manda aceitar as alíquotas dos dois anos. */
const ACCEPTANCE_SOURCES: Record<RateTag, string> = {
  pIBSUF: "regra UB18-10, exceção 4",
  pIBSMun: "regra UB37-10, exceção 4",
  pCBS: "cronograma, Observação 1, e regra UB56-20, exceção 7",
};

function describeAccepted2027Rate(tag: RateTag, issuedAt: IsoDate): string {
  const law = isInPeriod("testYear", issuedAt)
    ? "A lei fixa 0,1% de IBS e 0,9% de CBS para 2026, mas a"
    : "A";
  const acceptance = `É a alíquota de 2027. ${law} NT 2025.002 v1.62 manda aceitar as alíquotas de 2026 e as de 2027 em nota emitida até 28/02/2027 (${ACCEPTANCE_SOURCES[tag]}).`;
  return tag === "pCBS"
    ? `${acceptance} A regra UB56-10, própria da CBS de 2026, não foi reescrita e ainda pede 0,9% (rejeição 1037).`
    : acceptance;
}

/** Por que a divergência sem dispensa nem período de aceitação é aviso, e não erro. */
function findUnconfirmedRateId({ context, legal, document, issuedAt }: RateMismatch): NoticeId {
  if (legal === ZERO_FOR_INCENTIVIZED_AREA) {
    return "CR007.zfmCbsRate";
  }
  if (context.classTrib?.flags.regularTaxation === true) {
    return "CR007.regularTaxationRate";
  }
  if (context.classTrib?.rateType !== "Padrão") {
    return "CR007.nonStandardRate";
  }
  if (legal.isConfirmed && document.environmentType === "2") {
    return "CR007.testEnvironmentCbs2027";
  }
  return isInPeriod("since2027", issuedAt) ? "CR007.transitionIbsRate" : "CR007.rate2025";
}

function buildRateNotice(mismatch: RateMismatch): AuditNotice {
  const { context, rates, legal, document, issuedAt } = mismatch;
  const { rejection, rule } = getValidation(rates, document, issuedAt);
  let id = findUnconfirmedRateId(mismatch);
  let action = NOTICE_ACTIONS.unexpectedRate(
    context.ofTax,
    legal.rateScale4,
    legal.article !== null ? "legislação" : "NT 2025.002",
  );
  let consequence = `Confira: a SEFAZ pode rejeitar a nota (rejeição ${rejection}, NT 2025.002 v1.62, regra ${rule}).`;
  if (isExemptFromRateValidation(rates.tag, document, issuedAt)) {
    consequence = `A regra ${rule} da NT 2025.002 não se aplica a esta finalidade ou regime.`;
    id = "CR007.exemptRate";
    action = NOTICE_ACTIONS.exemptRate;
  } else if (document.environmentType === "2" && isInPeriod("testYear", issuedAt)) {
    consequence =
      "A nota é de homologação (tpAmb = 2), ambiente que em 2026 aceita também as alíquotas de 2027.";
    id = "CR007.testEnvironmentRate";
    action = NOTICE_ACTIONS.testEnvironmentRate(legal.rateScale4);
  } else if (isAccepted2027Rate(mismatch)) {
    consequence = describeAccepted2027Rate(rates.tag, issuedAt);
    id = "CR007.accepted2027Rate";
    action = NOTICE_ACTIONS.accepted2027Rate(legal.rateScale4);
  } else if (isConcentratedPurchase(document, issuedAt)) {
    consequence += GOV_PURCHASE_EXCEPTION;
    id = "CR007.govPurchaseRate";
    action = NOTICE_ACTIONS.govPurchaseRate(context.ofTax, legal.rateScale4);
  }
  return createNotice(id, {
    itemNumber: context.itemNumber,
    group: rates.tag,
    tax: rates.tag === "pCBS" ? "CBS" : "IBS",
    message: `${describeMismatch(mismatch)} ${consequence} ${DECLARED_RATE_USED}`,
    action,
  });
}

/** Por que a nota ficou sem alíquota a comparar. */
function explainUnknownRate(
  document: ParsedNfeDocumentMeta,
  issuedAt: IsoDate,
): { readonly id: NoticeId; readonly reason: string; readonly action: string } {
  // De 2029 em diante falta a própria alíquota, qualquer que seja o comprador.
  if (
    document.govPurchase !== null &&
    isInPeriod("transitionYears", issuedAt) &&
    !findGovBuyer(document)
  ) {
    return ["5", "6"].includes(document.govPurchase?.entityType ?? "")
      ? {
          id: "CR007.divergentBuyerRate",
          reason:
            "em compra de consórcio público ou do Comitê Gestor do IBS, a LC 214/2025 (art. 473, §§ 4º e 6º) e a NT 2025.002 (regras UB18-10 e UB37-10) indicam alíquotas diferentes",
          action: NOTICE_ACTIONS.divergentBuyerRate,
        }
      : {
          id: "CR007.unknownBuyer",
          reason:
            "a nota não informa um ente comprador válido (tpEnteGov), e a alíquota de compra governamental depende dele (LC 214/2025, art. 473)",
          action: NOTICE_ACTIONS.unknownBuyer,
        };
  }
  const year = issuedAt.slice(0, 4);
  return {
    id: "CR007.unpublishedRate",
    reason: `ainda não há alíquota oficial publicada para comparar com esta nota, emitida em ${year}`,
    action: NOTICE_ACTIONS.unpublishedRate(year),
  };
}

/**
 * Fornecedor no Simples Nacional ou MEI, sem opção pelo regime regular do IBS e da CBS: o redutor
 * de compra governamental não se aplica (LC 214/2025, art. 472, parágrafo único, III).
 */
function isUnderSimplesRegime({ issuer }: ParsedNfeDocumentMeta): boolean {
  const taxRegimeCode = issuer?.taxRegimeCode ?? "";
  return (
    taxRegimeCode === "4" ||
    (["1", "2"].includes(taxRegimeCode) && (issuer?.ibsCbsRegimeType ?? null) === null)
  );
}

/**
 * Compara o redutor de compra governamental com o que o Senado fixou para o exercício. É aviso, e
 * não erro, porque a nota não informa se a compra está nas exceções do art. 472. O redutor é
 * fixado ano a ano (arts. 370 e 472): sem ato para o exercício, não se usa o de outro ano.
 */
function evaluateGovPurchaseReduction(nfe: ParsedNfe, issuedAt: IsoDate): readonly AuditNotice[] {
  const { govPurchase } = nfe.document;
  const year = issuedAt.slice(0, 4);
  if (
    govPurchase === null ||
    !isInPeriod("since2027", issuedAt) ||
    isInPostponedPeriod(issuedAt) ||
    isUnderSimplesRegime(nfe.document) ||
    !nfe.items.some((item) => item.ibsCbs?.details)
  ) {
    return [];
  }
  const declared = `Redutor de compra governamental (${formatRateScale4Percent(govPurchase.reductionRateScale4)})`;
  const reference = findCbsReference(issuedAt);
  if (reference === undefined) {
    return [
      buildReductionNotice(
        "CR007.govReductionUnpublished",
        `${declared} não conferido: o redutor é fixado para cada ano (LC 214/2025, arts. 370 e 472), e ainda não há percentual oficial publicado para comparar com esta nota, emitida em ${year}.`,
        NOTICE_ACTIONS.unpublishedRate(year),
      ),
    ];
  }
  const expectedScale4 = bpsToScale4(reference.govPurchaseReductionBps);
  if (govPurchase.reductionRateScale4 === expectedScale4) {
    return [];
  }
  return [
    buildReductionNotice(
      "CR007.govReductionMismatch",
      `${declared} diferente do fixado para ${year} (${formatRateScale4Percent(expectedScale4)}: ${findLegalActTitle(reference.sourceId)}, art. 2º).`,
      NOTICE_ACTIONS.govReduction,
    ),
  ];
}

function buildReductionNotice(id: NoticeId, reason: string, action: string): AuditNotice {
  return createNotice(id, {
    itemNumber: null,
    group: "pRedutor",
    message: `${reason} Os valores foram calculados com o redutor informado na nota.`,
    action,
  });
}

/**
 * Excesso de sublimite sem regime regular (CRT 2, sem tpRegimeIBSCBS): a NT 2026.005 (item 2.3)
 * manda zerar a CBS de gIBSCBS, que vai em gTribSN. É aviso porque a rejeição 1037 não se aplica
 * (NT 2025.002 v1.62, regra UB56-20, exceção 4) e não há outra.
 */
function buildExcessCbsNotice(itemNumber: number, declaredScale4: number): AuditNotice {
  return createNotice("CR007.excessCbs", {
    itemNumber,
    group: "pCBS",
    tax: "CBS",
    message: `Item ${itemNumber}: alíquota nominal da CBS (${formatRateScale4Percent(declaredScale4)}) diferente de zero em gIBSCBS. A nota declara Simples Nacional com excesso de sublimite, sem regime regular (CRT 2), e a NT 2026.005 (item 2.3) manda zerar essa alíquota, porque a CBS vai em gTribSN. Não há rejeição prevista para esse caso. ${DECLARED_RATE_USED}`,
    action: NOTICE_ACTIONS.excessCbsRate,
  });
}

export interface Cr007Evaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
}

/**
 * CR007 — Compara as alíquotas nominais (pIBSUF, pIBSMun e pCBS) com a lei e com a tabela oficial
 * de alíquotas da CBS (IT 2026.002). A divergência é erro nas notas de 2026 e, na CBS, também de
 * 01/03 a 31/12/2027, porque a tabela traz o número. Nas demais, é aviso, assim
 * como a alíquota de 2027 em nota de 2026, que a NT manda aceitar. O
 * que não tem valor oficial a comparar gera um único aviso por nota.
 */
export function evaluateCr007(nfe: ParsedNfe): Cr007Evaluation {
  const issuedAt = toCalendarDate(nfe.document.issuedAt);
  // Sem data válida não há ano de referência; o aviso de dhEmi já cobre a nota.
  if (issuedAt === null) {
    return { findings: [], notices: [] };
  }
  const findings: AuditFinding[] = [];
  const notices: AuditNotice[] = [...evaluateGovPurchaseReduction(nfe, issuedAt)];
  const unknownTags = new Set<RateTag>();
  const simplesPeriod = getSimplesPeriod(nfe.document);

  for (const item of nfe.items) {
    const details = item.ibsCbs?.details;
    if (!details) {
      continue;
    }
    for (const rates of SLICE_RATES) {
      const context = buildTaxSliceContext(item, rates.name, nfe.document);
      const { cst, classTrib } = context;
      // Código inválido (CR002, CR003) ou que não admite gIBSCBS (CR001) já é erro no item.
      if (cst === null || classTrib === null || !cst.flags.requiresTaxation) {
        continue;
      }
      if (
        rates.tag === "pCBS" &&
        !classTrib.flags.regularTaxation &&
        getSimplesModality(nfe.document) === "excess" &&
        (simplesPeriod === "inForce" || simplesPeriod === "uncertain")
      ) {
        const declared = getTaxSlice(details, rates.name).nominalRateScale4;
        // Fora do fornecimento ou com datas em conflito, a nota já recebe aviso do Simples.
        if (simplesPeriod === "inForce" && isOrdinarySupply(nfe.document) && declared !== 0) {
          notices.push(buildExcessCbsNotice(item.itemNumber, declared));
        }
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
        const mismatch = {
          context,
          rates,
          declaredScale4,
          legal,
          document: nfe.document,
          issuedAt,
        };
        if (isRateError(mismatch)) {
          findings.push(buildRateFinding(mismatch));
        } else {
          notices.push(buildRateNotice(mismatch));
        }
      }
    }
  }

  if (unknownTags.size > 0 && isInPostponedPeriod(issuedAt)) {
    notices.push(
      createNotice("CR007.postponedRates", {
        itemNumber: null,
        group: "pCBS",
        message: POSTPONED_RATES_MESSAGE,
        action: NOTICE_ACTIONS.postponedRates,
      }),
    );
  } else if (unknownTags.size > 0) {
    const isCbsUnknown = unknownTags.has("pCBS");
    const isIbsUnknown = unknownTags.has("pIBSUF") || unknownTags.has("pIBSMun");
    const taxes = [isIbsUnknown ? "do IBS" : null, isCbsUnknown ? "da CBS" : null]
      .filter((label) => label !== null)
      .join(" e ");
    const { id, reason, action } = explainUnknownRate(nfe.document, issuedAt);
    notices.push(
      createNotice(id, {
        itemNumber: null,
        group: isCbsUnknown ? "pCBS" : "pIBSUF",
        ...(isCbsUnknown && isIbsUnknown ? {} : { tax: isCbsUnknown ? "CBS" : "IBS" }),
        message: `Alíquota nominal ${taxes} não conferida: ${reason}. Os valores foram calculados com as alíquotas informadas na nota.`,
        action,
      }),
    );
  }
  return { findings, notices };
}
