import { findClassTrib, findCst } from "@audita-reforma/dados";
import type { ClassTribEntry, CstEntry } from "@audita-reforma/dados";
import { toCalendarDate } from "../calendar-date.js";
import { calculateExpectedTaxCents, formatCentsBrl } from "../money.js";
import type {
  AuditFinding,
  LegalBasis,
  ParsedIbsCbsDetails,
  ParsedNfeDocumentMeta,
  ParsedNfeItem,
  ParsedTaxSlice,
} from "../types.js";
import { FINDING_ACTIONS } from "./actions.js";
import { buildCr004LegalBasis, buildCr005LegalBasis } from "./legal-basis.js";
import type { RuleTableReference, TaxLegalReference } from "./legal-basis.js";
import { findStatutoryRate } from "./legal-rates.js";
import { createFinding } from "./registry/create.js";
import type { FindingId } from "./registry/create.js";
import type { SliceCondition } from "./registry/nfe-findings.js";
import { DEFAULT_NOTE, ntRule } from "./registry/nt-rules.js";
import type { NtValidation } from "./registry/nt-rules.js";
import { isInPeriod } from "./registry/periods.js";
import { sefazRejection } from "./registry/rejections.js";

/** Tolerância da NT 2025.002 para valores recalculados: R$ 0,01 a mais ou a menos. */
export const TOLERANCE_CENTS = 1;

export type TaxSliceName = "gIBSUF" | "gIBSMun" | "gCBS";

const SLICE_LABELS: Record<TaxSliceName, string> = {
  gIBSUF: "do IBS UF",
  gIBSMun: "do IBS Municipal",
  gCBS: "da CBS",
};

/** Tributo do item em conferência, com as entradas das tabelas oficiais que se aplicam a ele. */
export interface TaxSliceContext {
  readonly itemNumber: number;
  readonly name: TaxSliceName;
  /** Nome do tributo com a preposição, para compor mensagens: "da CBS", "do IBS UF". */
  readonly ofTax: string;
  /** null quando o CST não existe na tabela oficial (apontado pela CR002). */
  readonly cst: CstEntry | null;
  /** null quando o cClassTrib não existe ou não pertence ao CST do item (apontado pela CR003). */
  readonly classTrib: ClassTribEntry | null;
  /** Fatos da nota e do item que determinam os artigos de lei citados no achado. */
  readonly legal: Required<
    Pick<TaxLegalReference, "issuedAt" | "nominalRateArticle" | "hasReduction" | "hasGovReduction">
  >;
}

const SLICE_GETTERS: Record<TaxSliceName, (details: ParsedIbsCbsDetails) => ParsedTaxSlice> = {
  gIBSUF: (details) => details.ibsUf,
  gIBSMun: (details) => details.ibsMun,
  gCBS: (details) => details.cbs,
};

export function getTaxSlice(details: ParsedIbsCbsDetails, name: TaxSliceName): ParsedTaxSlice {
  return SLICE_GETTERS[name](details);
}

/** false nos regimes especiais da CBS que o núcleo ainda não recalcula. */
export function isCbsRecalculated(details: ParsedIbsCbsDetails): boolean {
  return !details.hasCbsAlcZfm && !details.hasCbsTransition408;
}

function buildLegalFacts(
  name: TaxSliceName,
  slice: ParsedTaxSlice | null,
  document: ParsedNfeDocumentMeta,
  cst: CstEntry | null,
  classTrib: ClassTribEntry | null,
): TaxSliceContext["legal"] {
  const issuedAt = toCalendarDate(document.issuedAt);
  const { govPurchase } = document;
  // Os arts. 343 e 346 tratam de fatos geradores de 2026; em compra governamental, a partir de
  // 2027, a alíquota segue os arts. 372 e 473, conferidos pela CR007.
  const isRateSetByLaw =
    issuedAt !== null &&
    isInPeriod("lawEffective", issuedAt) &&
    !(govPurchase !== null && isInPeriod("since2027", issuedAt)) &&
    classTrib?.flags.regularTaxation !== true;
  const statutory = isRateSetByLaw ? findStatutoryRate(name, issuedAt) : null;
  const reduction = slice?.reduction ?? null;
  return {
    issuedAt,
    nominalRateArticle:
      statutory !== null && statutory.rateScale4 === slice?.nominalRateScale4
        ? statutory.article
        : null,
    // Em compra governamental, gRed é obrigatório mesmo sem redução: pRedAliq vem zerado.
    hasReduction:
      cst?.flags.rateReduction === true ||
      (reduction !== null && (reduction.reductionRateScale4 > 0 || govPurchase === null)),
    hasGovReduction: (govPurchase?.reductionRateScale4 ?? 0) > 0,
  };
}

export function buildTaxSliceContext(
  item: ParsedNfeItem,
  name: TaxSliceName,
  document: ParsedNfeDocumentMeta,
): TaxSliceContext {
  const cstCode = item.ibsCbs?.cst ?? null;
  const classTribCode = item.ibsCbs?.cClassTrib ?? null;
  const cst = cstCode !== null ? (findCst(cstCode) ?? null) : null;
  const classTribEntry = classTribCode !== null ? (findClassTrib(classTribCode) ?? null) : null;
  const classTrib = cst !== null && classTribEntry?.cst === cst.code ? classTribEntry : null;
  const details = item.ibsCbs?.details ?? null;
  const slice = details !== null ? getTaxSlice(details, name) : null;
  return {
    itemNumber: item.itemNumber,
    name,
    ofTax: SLICE_LABELS[name],
    cst,
    classTrib,
    legal: buildLegalFacts(name, slice, document, cst, classTrib),
  };
}

export function describeRejection(validation: NtValidation): string {
  return `Seria rejeitada hoje pela SEFAZ: rejeição ${validation.rejection} (${validation.note ?? DEFAULT_NOTE}, regra ${validation.rule}).`;
}

/**
 * O que o achado confere, e portanto o que ele pode citar: a redução de alíquota, a alíquota
 * efetiva (nominal e reduções) ou, por padrão, nenhuma das duas (diferimento e devolução).
 */
export type SliceLegalScope = "reduction" | "effectiveRate" | "none";

function buildSliceLegalBasis(
  { name, legal }: TaxSliceContext,
  scope: SliceLegalScope,
  reference: RuleTableReference,
): LegalBasis {
  const { issuedAt, nominalRateArticle, hasReduction, hasGovReduction } = legal;
  const taxReference: TaxLegalReference = {
    ...reference,
    issuedAt,
    ...(scope !== "none" ? { hasReduction, hasGovReduction } : {}),
    ...(scope === "effectiveRate" ? { nominalRateArticle } : {}),
  };
  return name === "gCBS" ? buildCr004LegalBasis(taxReference) : buildCr005LegalBasis(taxReference);
}

function getFindingId(name: TaxSliceName, condition: SliceCondition): FindingId {
  return name === "gCBS" ? `CR004.gCBS.${condition}` : `CR005.${name}.${condition}`;
}

/** Regras de validação do valor de cada tributo do item. */
const VALUE_VALIDATIONS: Record<TaxSliceName, NtValidation> = {
  gIBSUF: ntRule("UB35-10"),
  gIBSMun: ntRule("UB54-10"),
  gCBS: ntRule("UB67-10"),
};

/**
 * O valor também falha na conta da NT, que usa a alíquota efetiva, o diferimento e a devolução
 * declarados na nota. O recálculo da ferramenta usa a redução oficial: se só a redução está errada, a
 * conta da NT fecha, e a rejeição do valor não se aplica.
 */
function failsDeclaredFormula(
  slice: ParsedTaxSlice,
  baseCents: number,
  baseReductionCents: number,
): boolean {
  const declaredCents = calculateExpectedTaxCents({
    baseCents,
    baseReductionCents,
    effectiveRateScale4: slice.reduction?.effectiveRateScale4 ?? slice.nominalRateScale4,
    deferralCents: slice.deferral?.deferralCents ?? 0,
    refundCents: slice.refund?.refundCents ?? 0,
  });
  return Math.abs(slice.valueCents - declaredCents) > TOLERANCE_CENTS;
}

/** Achado de valor do imposto diferente do recalculado, com a fundamentação do sentido do erro. */
export function createTaxValueFinding(
  context: TaxSliceContext,
  valueTag: string,
  valueLabel: string,
  cents: { readonly expected: number; readonly found: number },
  /** Dados que entraram no recálculo além da alíquota. */
  inputs: {
    readonly slice: ParsedTaxSlice;
    readonly baseCents: number;
    readonly baseReductionCents: number;
    readonly hasDeferral: boolean;
  },
): AuditFinding {
  const { itemNumber, name, legal } = context;
  const differenceCents = cents.found - cents.expected;
  const expected = formatCentsBrl(cents.expected);
  const found = formatCentsBrl(cents.found);
  const reference: TaxLegalReference = { ...legal, differenceCents };
  return createFinding(getFindingId(name, "value"), {
    itemNumber,
    field: `IBSCBS.gIBSCBS.${name}.${valueTag}`,
    message: `Item ${itemNumber}: valor ${valueLabel} (${found}) diverge do recalculado (${expected}) em ${formatCentsBrl(Math.abs(differenceCents))}, acima da tolerância de R$ 0,01.`,
    expected,
    found,
    expectedCents: cents.expected,
    foundCents: cents.found,
    differenceCents,
    legalBasis: name === "gCBS" ? buildCr004LegalBasis(reference) : buildCr005LegalBasis(reference),
    action: FINDING_ACTIONS.wrongTaxValue(`${valueLabel} (${valueTag})`, cents.expected, {
      hasBaseReduction: inputs.baseReductionCents > 0,
      hasDeferral: inputs.hasDeferral,
      hasGovReduction: legal.hasGovReduction,
    }),
    ...(failsDeclaredFormula(inputs.slice, inputs.baseCents, inputs.baseReductionCents)
      ? { rejection: sefazRejection(VALUE_VALIDATIONS[name], legal.issuedAt) }
      : {}),
  });
}

/** Monta um achado da CR004 (CBS) ou da CR005 (IBS) sobre um campo do tributo. */
export function createSliceFinding(
  context: TaxSliceContext,
  condition: SliceCondition,
  validation: NtValidation,
  detail: {
    readonly field: string;
    readonly problem: string;
    readonly expected: string;
    readonly found: string;
    readonly action: string;
    readonly reference?: RuleTableReference;
    readonly legalScope?: SliceLegalScope;
    readonly cents?: { readonly expected: number; readonly found: number };
  },
): AuditFinding {
  return createFinding(getFindingId(context.name, condition), {
    itemNumber: context.itemNumber,
    field: `IBSCBS.gIBSCBS.${context.name}.${detail.field}`,
    message: `Item ${context.itemNumber}: ${detail.problem} ${describeRejection(validation)}`,
    expected: detail.expected,
    found: detail.found,
    ...(detail.cents
      ? {
          expectedCents: detail.cents.expected,
          foundCents: detail.cents.found,
          differenceCents: detail.cents.found - detail.cents.expected,
        }
      : {}),
    legalBasis: buildSliceLegalBasis(context, detail.legalScope ?? "none", detail.reference ?? {}),
    action: detail.action,
    rejection: sefazRejection(validation, context.legal.issuedAt),
  });
}
