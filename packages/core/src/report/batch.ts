import { getManifest } from "@audita-reforma/dados";
import { CORE_VERSION } from "../rules/index.js";
import type { AuditFinding, AuditResult } from "../types.js";
import type {
  BatchAuditReport,
  BatchFileErrorCode,
  BatchInvoiceReport,
  BatchSummary,
  InvoiceAuditStatus,
} from "./types.js";

/**
 * Soma as diferenças monetárias por item sem dupla contagem:
 * - CBS: CR004 em IBSCBS.gIBSCBS.gCBS.vCBS
 * - IBS: CR005 em IBSCBS.gIBSCBS.vIBS (já consolida vIBSUF + vIBSMun - vCredPres)
 * Ignora CR006 (totalizadores IBSCBSTot) para não misturar erro de totalização com apuração dos itens.
 */
export function sumItemTaxDifferences(findings: readonly AuditFinding[]): {
  readonly ibsDifferenceCents: bigint;
  readonly cbsDifferenceCents: bigint;
} {
  let ibsDifferenceCents = 0n;
  let cbsDifferenceCents = 0n;

  for (const finding of findings) {
    if (finding.differenceCents === undefined) {
      continue;
    }
    if (finding.ruleCode === "CR004" && finding.field === "IBSCBS.gIBSCBS.gCBS.vCBS") {
      cbsDifferenceCents += BigInt(finding.differenceCents);
    } else if (finding.ruleCode === "CR005" && finding.field === "IBSCBS.gIBSCBS.vIBS") {
      ibsDifferenceCents += BigInt(finding.differenceCents);
    }
  }

  return { ibsDifferenceCents, cbsDifferenceCents };
}

export function classifyInvoiceStatus(errorCount: number, noticesCount: number): InvoiceAuditStatus {
  if (errorCount > 0) {
    return "divergencias";
  }
  if (noticesCount > 0) {
    return "nao_conferido";
  }
  return "ok";
}

export function createInvoiceReportFromAudit(
  filePath: string,
  displayPath: string,
  result: AuditResult,
): BatchInvoiceReport {
  const status = classifyInvoiceStatus(result.summary.errorCount, result.summary.noticesCount);
  const { ibsDifferenceCents, cbsDifferenceCents } = sumItemTaxDifferences(result.findings);
  const issuer = result.document.issuer ?? null;

  return {
    filePath,
    displayPath,
    status,
    accessKey: result.document.accessKey,
    number: result.document.number,
    series: result.document.series,
    issuedAt: result.document.issuedAt,
    issuerTaxId: issuer?.taxId ?? null,
    issuerTaxIdType: issuer?.taxIdType ?? null,
    issuerName: issuer?.name ?? null,
    findings: result.findings,
    notices: result.notices,
    error: null,
    ibsDifferenceCents,
    cbsDifferenceCents,
  };
}

export function createErrorInvoiceReport(
  filePath: string,
  displayPath: string,
  code: BatchFileErrorCode,
  message: string,
): BatchInvoiceReport {
  return {
    filePath,
    displayPath,
    status: "erro",
    accessKey: null,
    number: null,
    series: null,
    issuedAt: null,
    issuerTaxId: null,
    issuerTaxIdType: null,
    issuerName: null,
    findings: [],
    notices: [],
    error: { code, message },
    ibsDifferenceCents: 0n,
    cbsDifferenceCents: 0n,
  };
}

export function summarizeBatchInvoices(invoices: readonly BatchInvoiceReport[]): BatchSummary {
  let okCount = 0;
  let divergentCount = 0;
  let notCheckedCount = 0;
  let errorCount = 0;
  let totalIbsDifferenceCents = 0n;
  let totalCbsDifferenceCents = 0n;

  for (const invoice of invoices) {
    if (invoice.status === "ok") {
      okCount += 1;
    } else if (invoice.status === "divergencias") {
      divergentCount += 1;
    } else if (invoice.status === "nao_conferido") {
      notCheckedCount += 1;
    } else {
      errorCount += 1;
    }
    totalIbsDifferenceCents += invoice.ibsDifferenceCents;
    totalCbsDifferenceCents += invoice.cbsDifferenceCents;
  }

  return {
    totalInvoices: invoices.length,
    okCount,
    divergentCount,
    notCheckedCount,
    errorCount,
    totalIbsDifferenceCents,
    totalCbsDifferenceCents,
  };
}

export function buildBatchReport(
  invoices: readonly BatchInvoiceReport[],
  clientVersion: string = CORE_VERSION,
): BatchAuditReport {
  const manifest = getManifest();
  return {
    cliVersion: clientVersion,
    coreVersion: CORE_VERSION,
    dataManifestVersion: manifest.schemaVersion,
    dataTables: manifest.entries.map((entry) => ({
      table: entry.table,
      documentVersion: entry.documentVersion,
      collectedAt: entry.collectedAt,
    })),
    summary: summarizeBatchInvoices(invoices),
    invoices,
  };
}
