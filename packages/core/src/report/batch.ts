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

const CBS_VALUE_FIELD = "IBSCBS.gIBSCBS.gCBS.vCBS";
const IBS_VALUE_FIELDS: ReadonlySet<string> = new Set([
  "IBSCBS.gIBSCBS.gIBSUF.vIBSUF",
  "IBSCBS.gIBSCBS.gIBSMun.vIBSMun",
  "IBSCBS.gIBSCBS.vIBS",
]);

export interface ItemTaxDifferences {
  /** Soma líquida (encontrado − esperado): diferenças a mais e a menos se compensam. */
  readonly ibsDifferenceCents: bigint;
  readonly cbsDifferenceCents: bigint;
  /** Soma dos valores absolutos, sem compensação. */
  readonly ibsAbsoluteDifferenceCents: bigint;
  readonly cbsAbsoluteDifferenceCents: bigint;
}

function absolute(value: bigint): bigint {
  return value < 0n ? -value : value;
}

/**
 * Soma as diferenças monetárias por item sem dupla contagem:
 * - CBS: CR004 em vCBS;
 * - IBS: CR005 em vIBSUF, vIBSMun e vIBS. Não se sobrepõem, porque vIBS é conferido contra as
 *   parcelas declaradas: a soma dos três equivale à diferença entre vIBS e o valor recalculado.
 * Ignora vDif, que já se reflete no imposto, e CR006, para não misturar totalização com apuração.
 */
export function sumItemTaxDifferences(findings: readonly AuditFinding[]): ItemTaxDifferences {
  let ibsDifferenceCents = 0n;
  let cbsDifferenceCents = 0n;
  let ibsAbsoluteDifferenceCents = 0n;
  let cbsAbsoluteDifferenceCents = 0n;

  for (const finding of findings) {
    if (finding.differenceCents === undefined) {
      continue;
    }
    const difference = BigInt(finding.differenceCents);
    if (finding.ruleCode === "CR004" && finding.field === CBS_VALUE_FIELD) {
      cbsDifferenceCents += difference;
      cbsAbsoluteDifferenceCents += absolute(difference);
    } else if (finding.ruleCode === "CR005" && IBS_VALUE_FIELDS.has(finding.field)) {
      ibsDifferenceCents += difference;
      ibsAbsoluteDifferenceCents += absolute(difference);
    }
  }

  return {
    ibsDifferenceCents,
    cbsDifferenceCents,
    ibsAbsoluteDifferenceCents,
    cbsAbsoluteDifferenceCents,
  };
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
