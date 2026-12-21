import { CORE_VERSION, CoreError, auditNfeXml } from "@audita-reforma/core";
import type { AuditFinding } from "@audita-reforma/core";
import { getManifest } from "@audita-reforma/dados";
import {
  DEFAULT_BATCH_LIMITS,
  readXmlFileSafely,
  SafeFileReadError,
  scanInputPaths,
} from "./scanner.js";
import type {
  BatchAuditReport,
  BatchInvoiceReport,
  BatchLimits,
  BatchSummary,
  CliExitCode,
  InvoiceAuditStatus,
} from "./types.js";

export const CLI_VERSION = "0.1.0";

export interface BatchAuditOptions {
  readonly limits?: Partial<BatchLimits>;
  readonly cwd?: string;
}

/**
 * Soma as diferenças monetárias por item sem dupla contagem:
 * - CBS: CR004 em IBSCBS.gIBSCBS.gCBS.vCBS
 * - IBS: CR005 em IBSCBS.gIBSCBS.vIBS (já consolida vIBSUF + vIBSMun - vCredPres)
 * Ignora CR006 (totalizadores IBSCBSTot) para não misturar erro de totalização com apuração dos itens.
 */
function sumItemTaxDifferences(findings: readonly AuditFinding[]): {
  ibsDifferenceCents: bigint;
  cbsDifferenceCents: bigint;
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

function classifyInvoiceStatus(errorCount: number, noticesCount: number): InvoiceAuditStatus {
  if (errorCount > 0) {
    return "divergencias";
  }
  if (noticesCount > 0) {
    return "nao_conferido";
  }
  return "ok";
}

export function determineExitCode(summary: BatchSummary): CliExitCode {
  if (summary.divergentCount > 0 || summary.errorCount > 0) {
    return 1;
  }
  return 0;
}

export function runBatchAudit(
  inputs: readonly string[],
  options: BatchAuditOptions = {},
): BatchAuditReport {
  const limits: BatchLimits = {
    maxFileBytes: options.limits?.maxFileBytes ?? DEFAULT_BATCH_LIMITS.maxFileBytes,
    maxFiles: options.limits?.maxFiles ?? DEFAULT_BATCH_LIMITS.maxFiles,
    maxTotalBytes: options.limits?.maxTotalBytes ?? DEFAULT_BATCH_LIMITS.maxTotalBytes,
  };
  const cwd = options.cwd ?? process.cwd();

  const scanned = scanInputPaths(inputs, limits, cwd);
  const invoices: BatchInvoiceReport[] = [];

  let okCount = 0;
  let divergentCount = 0;
  let notCheckedCount = 0;
  let errorCount = 0;
  let totalIbsDifferenceCents = 0n;
  let totalCbsDifferenceCents = 0n;

  for (const entry of scanned) {
    if (entry.kind === "error") {
      errorCount += 1;
      invoices.push({
        filePath: entry.filePath,
        displayPath: entry.displayPath,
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
        error: {
          code: entry.code,
          message: entry.message,
        },
        ibsDifferenceCents: 0n,
        cbsDifferenceCents: 0n,
      });
      continue;
    }

    try {
      const xml = readXmlFileSafely(entry.filePath, limits.maxFileBytes);
      const result = auditNfeXml(xml, { maxXmlBytes: limits.maxFileBytes });
      const status = classifyInvoiceStatus(result.summary.errorCount, result.summary.noticesCount);
      const { ibsDifferenceCents, cbsDifferenceCents } = sumItemTaxDifferences(result.findings);

      if (status === "ok") {
        okCount += 1;
      } else if (status === "divergencias") {
        divergentCount += 1;
      } else {
        notCheckedCount += 1;
      }

      totalIbsDifferenceCents += ibsDifferenceCents;
      totalCbsDifferenceCents += cbsDifferenceCents;

      const issuer = result.document.issuer ?? null;
      invoices.push({
        filePath: entry.filePath,
        displayPath: entry.displayPath,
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
      });
    } catch (err) {
      errorCount += 1;
      const errorInfo =
        err instanceof SafeFileReadError
          ? { code: err.code, message: err.message }
          : err instanceof CoreError
            ? { code: err.code, message: err.message }
            : {
                code: "UNEXPECTED_ERROR" as const,
                message: "Erro inesperado ao conferir o arquivo XML.",
              };

      invoices.push({
        filePath: entry.filePath,
        displayPath: entry.displayPath,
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
        error: errorInfo,
        ibsDifferenceCents: 0n,
        cbsDifferenceCents: 0n,
      });
    }
  }

  const manifest = getManifest();
  return {
    cliVersion: CLI_VERSION,
    coreVersion: CORE_VERSION,
    dataManifestVersion: manifest.schemaVersion,
    dataTables: manifest.entries.map((entry) => ({
      table: entry.table,
      documentVersion: entry.documentVersion,
      collectedAt: entry.collectedAt,
    })),
    summary: {
      totalInvoices: invoices.length,
      okCount,
      divergentCount,
      notCheckedCount,
      errorCount,
      totalIbsDifferenceCents,
      totalCbsDifferenceCents,
    },
    invoices,
  };
}
