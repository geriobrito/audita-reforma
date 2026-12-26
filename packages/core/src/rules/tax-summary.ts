import type {
  AuditFinding,
  AuditNotice,
  NoticeKind,
  ParsedIbsCbsDetails,
  ParsedTaxSlice,
  RuleCode,
  TaxName,
  TaxRateSummary,
  TaxStatus,
  TaxSummary,
} from "../types.js";

const MAX_LISTED_RATES = 3;
/** Regras da NFS-e nacional: CR101 em diante. */
const NFSE_RULE = /^CR1/;
/**
 * Regras de código: sem CST e cClassTrib válidos, redução e alíquota não são comparadas. A CR109 deixa
 * em dúvida o cClassTrib, e com ele a redução usada no recálculo.
 */
const CODE_RULES: ReadonlySet<RuleCode> = new Set(["CR002", "CR003", "CR102", "CR103", "CR109"]);

/** Onde mostrar um achado ou aviso, e que tributo ele atinge. */
export interface OccurrenceScope {
  /** Tributo atingido; null quando atinge o IBS e a CBS. */
  readonly tax: TaxName | null;
  /** true para código, grupo e total da nota: não é de um tributo só ou não é do cálculo dele. */
  readonly isDocumentWide: boolean;
}

/**
 * Tributo de um campo como IBSCBS.gIBSCBS.gCBS.vCBS ou IBSCBSTot.gIBS.vIBS. Na NFS-e, as alíquotas
 * ficam em IBSCBS.valores.uf, .mun (IBS) e .fed (CBS).
 */
function findFieldTax(field: string): TaxName | null {
  if (/\b(?:gCBS|vCBSEstCred|vCBSSN|valores\.fed)\b/.test(field)) {
    return "CBS";
  }
  return /\b(?:gIBS|gIBSUF|gIBSMun|vIBS|vIBSEstCred|vIBSSN|valores\.uf|valores\.mun)\b/.test(field)
    ? "IBS"
    : null;
}

export function getFindingScope(finding: AuditFinding): OccurrenceScope {
  const tax = findFieldTax(finding.field);
  // A NFS-e não tem itens: a falta do número não indica um campo de totais.
  const isTotal = finding.itemNumber === null && !NFSE_RULE.test(finding.ruleCode);
  return { tax, isDocumentWide: tax === null || isTotal };
}

export function getNoticeScope(notice: AuditNotice): OccurrenceScope {
  const tax = notice.tax ?? null;
  return { tax, isDocumentWide: tax === null };
}

export function getNoticeKind({ kind }: Pick<AuditNotice, "kind">): NoticeKind {
  return kind ?? "unchecked";
}

function affects({ tax }: OccurrenceScope, target: TaxName): boolean {
  return tax === null || tax === target;
}

function summarizeRates(
  slices: readonly ParsedTaxSlice[],
  getRate: (slice: ParsedTaxSlice) => number,
): TaxRateSummary {
  const distinct = [...new Set(slices.map(getRate))].sort((a, b) => a - b);
  return { values: distinct.slice(0, MAX_LISTED_RATES), distinctCount: distinct.length };
}

const SLICES = {
  IBS: [
    { label: "UF", get: (details: ParsedIbsCbsDetails) => details.ibsUf },
    { label: "Município", get: (details: ParsedIbsCbsDetails) => details.ibsMun },
  ],
  CBS: [{ label: null, get: (details: ParsedIbsCbsDetails) => details.cbs }],
} as const;

const getEffectiveRate = (slice: ParsedTaxSlice) =>
  slice.reduction?.effectiveRateScale4 ?? slice.nominalRateScale4;

function findStatus(
  hasError: boolean,
  hasWarning: boolean,
  isPartial: boolean,
  recalculatedItemCount: number,
): TaxStatus {
  if (hasError) {
    return isPartial ? "divergencia_parcial" : "divergencia";
  }
  // O aviso não prova erro, mas também não permite dizer que está conforme.
  if (!isPartial) {
    return hasWarning ? "aviso" : "conforme";
  }
  return recalculatedItemCount > 0 ? "nao_conferido_parcial" : "nao_conferido";
}

function sumBigInt(values: readonly number[]): bigint {
  return values.reduce((sum, value) => sum + BigInt(value), 0n);
}

function summarizeTax(
  tax: TaxName,
  details: readonly ParsedIbsCbsDetails[],
  recalculatedByItem: readonly (number | null)[],
  findings: readonly AuditFinding[],
  notices: readonly AuditNotice[],
): TaxSummary {
  const recalculated = recalculatedByItem.filter((cents) => cents !== null);
  const isFullyRecalculated = recalculated.length === details.length;

  const reaching = findings.filter((finding) => affects(getFindingScope(finding), tax));
  const noticeKinds = notices
    .filter((notice) => affects(getNoticeScope(notice), tax))
    .map(getNoticeKind);
  const hasError = reaching.some(({ severity }) => severity === "error");
  const hasWarning =
    reaching.some(({ severity }) => severity === "warning") || noticeKinds.includes("warning");
  const isPartial =
    !isFullyRecalculated ||
    noticeKinds.includes("unchecked") ||
    findings.some(({ ruleCode }) => CODE_RULES.has(ruleCode));

  const slices = SLICES[tax].map(({ label, get }) => ({ label, slices: details.map(get) }));
  return {
    tax,
    status: findStatus(hasError, hasWarning, isPartial, recalculated.length),
    itemCount: details.length,
    recalculatedItemCount: recalculated.length,
    baseCents: sumBigInt(details.map(({ baseCents }) => baseCents)),
    baseReductionCents: sumBigInt(
      details.map((item) =>
        tax === "IBS" ? item.baseReductionIbsCents : item.baseReductionCbsCents,
      ),
    ),
    rates: slices.map(({ label, slices: taxSlices }) => ({
      label,
      nominal: summarizeRates(taxSlices, (slice) => slice.nominalRateScale4),
      effective: taxSlices.some((slice) => getEffectiveRate(slice) !== slice.nominalRateScale4)
        ? summarizeRates(taxSlices, getEffectiveRate)
        : null,
    })),
    deferralCents: sumBigInt(
      slices.flatMap(({ slices: taxSlices }) =>
        taxSlices.map((slice) => slice.deferral?.deferralCents ?? 0),
      ),
    ),
    declaredCents: sumBigInt(
      details.map((item) => (tax === "IBS" ? item.ibsTotalCents : item.cbs.valueCents)),
    ),
    recalculatedCents: isFullyRecalculated ? sumBigInt(recalculated) : null,
  };
}

/** Valores recalculados de cada item com gIBSCBS; null quando a regra não recalculou o tributo. */
export interface RecalculatedTaxes {
  readonly IBS: readonly (number | null)[];
  readonly CBS: readonly (number | null)[];
}

/**
 * Resume o IBS e a CBS da nota: valores somados dos itens com cálculo e situação de cada tributo.
 * A NFS-e, que não tem itens, entra como um só.
 */
export function summarizeTaxes(
  details: readonly ParsedIbsCbsDetails[],
  recalculated: RecalculatedTaxes,
  findings: readonly AuditFinding[],
  notices: readonly AuditNotice[],
): readonly TaxSummary[] {
  return (["IBS", "CBS"] as const).map((tax) =>
    summarizeTax(tax, details, recalculated[tax], findings, notices),
  );
}
