import {
  CoreError,
  auditNfeXml,
  createBatchCollector,
  createErrorInvoiceReport,
  createInvoiceReportFromAudit,
} from "@audita-reforma/core";
import {
  DEFAULT_BATCH_LIMITS,
  SafeFileReadError,
  readXmlFileSafely,
  scanInputPaths,
} from "./scanner.js";
import type {
  BatchAuditReport,
  BatchLimits,
  BatchSummary,
  CliExitCode,
} from "./types.js";

export const CLI_VERSION = "0.1.1";

export interface BatchAuditOptions {
  readonly limits?: Partial<BatchLimits>;
  readonly cwd?: string;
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
    maxOccurrences: options.limits?.maxOccurrences ?? DEFAULT_BATCH_LIMITS.maxOccurrences,
  };
  const cwd = options.cwd ?? process.cwd();

  const scanned = scanInputPaths(inputs, limits, cwd);
  const batch = createBatchCollector(limits.maxOccurrences);

  for (const entry of scanned) {
    if (entry.kind === "error") {
      batch.add(
        createErrorInvoiceReport(entry.filePath, entry.displayPath, entry.code, entry.message),
      );
      continue;
    }

    try {
      const xml = readXmlFileSafely(entry.filePath, limits.maxFileBytes);
      const result = auditNfeXml(xml, { maxXmlBytes: limits.maxFileBytes });
      batch.add(createInvoiceReportFromAudit(entry.filePath, entry.displayPath, result));
    } catch (err) {
      if (err instanceof SafeFileReadError) {
        batch.add(
          createErrorInvoiceReport(entry.filePath, entry.displayPath, err.code, err.message),
        );
      } else if (err instanceof CoreError) {
        batch.add(
          createErrorInvoiceReport(entry.filePath, entry.displayPath, err.code, err.message),
        );
      } else {
        batch.add(
          createErrorInvoiceReport(
            entry.filePath,
            entry.displayPath,
            "UNEXPECTED_ERROR",
            "Erro inesperado ao conferir o arquivo XML.",
          ),
        );
      }
    }
  }

  return batch.build(CLI_VERSION);
}
