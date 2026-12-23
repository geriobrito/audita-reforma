import type {
  AuditFinding,
  AuditNotice,
  ParsedIbsCbsDetails,
  ParsedTaxSlice,
  TaxName,
  TaxRateSummary,
  TaxStatus,
  TaxSummary,
} from "../types.js";

const MAX_LISTED_RATES = 3;

/** Onde mostrar um achado ou aviso, e que tributo ele atinge. */
export interface OccurrenceScope {
  /** Tributo atingido; null quando atinge o IBS e a CBS. */
  readonly tax: TaxName | null;
  /** true para código, grupo e total da nota: não é de um tributo só ou não é do cálculo dele. */
  readonly isDocumentWide: boolean;
}

/** Tributo de um campo como IBSCBS.gIBSCBS.gCBS.vCBS ou IBSCBSTot.gIBS.vIBS. */
function findFieldTax(field: string): TaxName | null {
  if (/\b(?:gCBS|vCBSEstCred)\b/.test(field)) {
    return "CBS";
  }
  return /\b(?:gIBS|gIBSUF|gIBSMun|vIBS|vIBSEstCred)\b/.test(field) ? "IBS" : null;
}

export function getFindingScope(finding: AuditFinding): OccurrenceScope {
  const tax = findFieldTax(finding.field);
  return { tax, isDocumentWide: tax === null || finding.itemNumber === null };
}

export function getNoticeScope(notice: AuditNotice): OccurrenceScope {
  const tax = notice.tax ?? null;
  return { tax, isDocumentWide: tax === null };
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
  hasFinding: boolean,
  isPartial: boolean,
  recalculatedItemCount: number,
): TaxStatus {
  if (hasFinding) {
    return isPartial ? "divergencia_parcial" : "divergencia";
  }
  if (!isPartial) {
    return "conforme";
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

  const hasFinding = findings.some((finding) => affects(getFindingScope(finding), tax));
  // Sem CST e cClassTrib válidos, a redução e a alíquota não são comparadas com as tabelas.
  const isPartial =
    !isFullyRecalculated ||
    notices.some((notice) => affects(getNoticeScope(notice), tax)) ||
    findings.some(({ ruleCode }) => ruleCode === "CR002" || ruleCode === "CR003");

  const slices = SLICES[tax].map(({ label, get }) => ({ label, slices: details.map(get) }));
  return {
    tax,
    status: findStatus(hasFinding, isPartial, recalculated.length),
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
