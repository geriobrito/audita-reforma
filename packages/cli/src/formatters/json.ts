import type { BatchAuditReport } from "../types.js";
import {
  formatBigIntCentsBrl,
  formatLegalBasisSummary,
  formatTaxId,
} from "./format-helpers.js";

const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_BIGINT = BigInt(Number.MIN_SAFE_INTEGER);

/**
 * Converte BigInt para inteiro JSON seguro quando cabe em Number.MAX_SAFE_INTEGER;
 * caso contrário preserva como string exata sem perda de precisão.
 */
function serializeExactCents(value: bigint): number | string {
  if (value <= MAX_SAFE_BIGINT && value >= MIN_SAFE_BIGINT) {
    return Number(value);
  }
  return value.toString();
}

export function formatReportAsJson(report: BatchAuditReport): string {
  const payload = {
    schemaVersion: 1,
    cliVersion: report.cliVersion,
    coreVersion: report.coreVersion,
    dataManifestVersion: report.dataManifestVersion,
    dataTables: report.dataTables,
    summary: {
      totalInvoices: report.summary.totalInvoices,
      okCount: report.summary.okCount,
      divergentCount: report.summary.divergentCount,
      notCheckedCount: report.summary.notCheckedCount,
      errorCount: report.summary.errorCount,
      totalIbsDifferenceCents: serializeExactCents(report.summary.totalIbsDifferenceCents),
      totalIbsDifferenceFormatted: formatBigIntCentsBrl(report.summary.totalIbsDifferenceCents, {
        showPositiveSign: true,
      }),
      totalCbsDifferenceCents: serializeExactCents(report.summary.totalCbsDifferenceCents),
      totalCbsDifferenceFormatted: formatBigIntCentsBrl(report.summary.totalCbsDifferenceCents, {
        showPositiveSign: true,
      }),
    },
    invoices: report.invoices.map((invoice) => ({
      file: invoice.displayPath,
      status: invoice.status,
      document: {
        accessKey: invoice.accessKey,
        number: invoice.number,
        series: invoice.series,
        issuedAt: invoice.issuedAt,
        issuer:
          invoice.issuerTaxId !== null || invoice.issuerName !== null
            ? {
                taxId: invoice.issuerTaxId,
                taxIdType: invoice.issuerTaxIdType,
                taxIdFormatted:
                  invoice.issuerTaxId !== null
                    ? formatTaxId(invoice.issuerTaxId, invoice.issuerTaxIdType)
                    : null,
                name: invoice.issuerName,
              }
            : null,
      },
      ibsDifferenceCents: serializeExactCents(invoice.ibsDifferenceCents),
      ibsDifferenceFormatted: formatBigIntCentsBrl(invoice.ibsDifferenceCents, {
        showPositiveSign: true,
      }),
      cbsDifferenceCents: serializeExactCents(invoice.cbsDifferenceCents),
      cbsDifferenceFormatted: formatBigIntCentsBrl(invoice.cbsDifferenceCents, {
        showPositiveSign: true,
      }),
      findings: invoice.findings.map((finding) => ({
        ruleCode: finding.ruleCode,
        severity: finding.severity,
        itemNumber: finding.itemNumber,
        field: finding.field,
        expected: finding.expected,
        found: finding.found,
        ...(finding.expectedCents !== undefined ? { expectedCents: finding.expectedCents } : {}),
        ...(finding.foundCents !== undefined ? { foundCents: finding.foundCents } : {}),
        ...(finding.differenceCents !== undefined
          ? {
              differenceCents: finding.differenceCents,
              differenceFormatted: formatBigIntCentsBrl(finding.differenceCents, {
                showPositiveSign: true,
              }),
            }
          : {}),
        legalBasisSummary: formatLegalBasisSummary(finding.legalBasis),
        legalBasis: finding.legalBasis,
        message: finding.message,
      })),
      notices: invoice.notices,
      error: invoice.error,
    })),
  };

  return `${JSON.stringify(payload, null, 2)}\n`;
}
