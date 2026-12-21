export type {
  BatchAuditReport,
  BatchFileErrorCode,
  BatchInvoiceError,
  BatchInvoiceReport,
  BatchLimits,
  BatchSummary,
  InvoiceAuditStatus,
} from "@audita-reforma/core";

export type OutputFormat = "texto" | "csv" | "json";

export type CliExitCode = 0 | 1 | 2;
