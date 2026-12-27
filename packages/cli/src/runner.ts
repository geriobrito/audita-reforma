import {
  CoreError,
  auditXml,
  createBatchCollector,
  createErrorInvoiceReport,
  createInvoiceReportFromAudit,
} from "@audita-reforma/core";
import { buildNoteId, rejectMissingNotes } from "./context-file.js";
import type { ContextEntry } from "./context-file.js";
import { createContextTracker } from "./context-tracker.js";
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

export const CLI_VERSION = "0.6.0";

export interface BatchAuditOptions {
  readonly limits?: Partial<BatchLimits>;
  readonly cwd?: string;
  /** Respostas do usuário, já conferidas por readContextFile. */
  readonly context?: readonly ContextEntry[];
  /** Recebe o que o usuário precisa saber e não cabe no relatório. */
  readonly onWarning?: (message: string) => void;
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
  const context = options.context ?? [];
  rejectMissingNotes(context, new Set(scanned.map(({ filePath }) => buildNoteId(filePath, cwd))));
  const tracker = createContextTracker(context);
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
      const noteId = buildNoteId(entry.filePath, cwd);
      const result = auditXml(xml, {
        maxXmlBytes: limits.maxFileBytes,
        confirmations: tracker.findEntries(noteId).map(({ confirmation }) => confirmation),
        noteId,
      });
      tracker.markReached(result.document, noteId);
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

  const warning = tracker.describeUnreached();
  if (warning !== null) {
    options.onWarning?.(warning);
  }
  return batch.build(CLI_VERSION);
}
