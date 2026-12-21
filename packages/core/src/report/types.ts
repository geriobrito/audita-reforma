import type { DataManifestEntry } from "@audita-reforma/dados";
import type { CoreErrorCode } from "../errors.js";
import type { AuditFinding, AuditNotice } from "../types.js";

export type InvoiceAuditStatus = "ok" | "divergencias" | "nao_conferido" | "erro";

export type BatchFileErrorCode =
  | CoreErrorCode
  | "ZIP_NOT_SUPPORTED"
  | "FILE_TOO_LARGE"
  | "SYMLINK_OUTSIDE_ROOT"
  | "UNSUPPORTED_FILE_TYPE"
  | "FILE_READ_ERROR"
  | "UNEXPECTED_ERROR";

export interface BatchLimits {
  /** Tamanho máximo por arquivo XML em bytes (padrão: 5 MiB). */
  readonly maxFileBytes: number;
  /** Quantidade máxima de arquivos descobertos em uma execução (padrão: 5.000). */
  readonly maxFiles: number;
  /** Volume total máximo de XMLs lidos no lote em bytes (padrão: 250 MiB). */
  readonly maxTotalBytes: number;
}

export const DEFAULT_BATCH_LIMITS: BatchLimits = {
  maxFileBytes: 5 * 1024 * 1024,
  maxFiles: 5_000,
  maxTotalBytes: 250 * 1024 * 1024,
};

export interface BatchInvoiceError {
  readonly code: BatchFileErrorCode;
  readonly message: string;
}

export interface BatchInvoiceReport {
  readonly filePath: string;
  readonly displayPath: string;
  readonly status: InvoiceAuditStatus;
  readonly accessKey: string | null;
  readonly number: string | null;
  readonly series: string | null;
  readonly issuedAt: string | null;
  readonly issuerTaxId: string | null;
  readonly issuerTaxIdType: "CNPJ" | "CPF" | null;
  readonly issuerName: string | null;
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
  readonly error: BatchInvoiceError | null;
  /** Soma líquida (encontrado - esperado) das diferenças monetárias de IBS nos itens (CR005/vIBS), em centavos. */
  readonly ibsDifferenceCents: bigint;
  /** Soma líquida (encontrado - esperado) das diferenças monetárias de CBS nos itens (CR004/vCBS), em centavos. */
  readonly cbsDifferenceCents: bigint;
}

export interface BatchSummary {
  readonly totalInvoices: number;
  readonly okCount: number;
  readonly divergentCount: number;
  readonly notCheckedCount: number;
  readonly errorCount: number;
  readonly totalIbsDifferenceCents: bigint;
  readonly totalCbsDifferenceCents: bigint;
}

export interface BatchAuditReport {
  readonly cliVersion: string;
  readonly coreVersion: string;
  readonly dataManifestVersion: number;
  readonly dataTables: readonly Pick<DataManifestEntry, "table" | "documentVersion" | "collectedAt">[];
  readonly summary: BatchSummary;
  readonly invoices: readonly BatchInvoiceReport[];
}
