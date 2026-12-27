import type { DataManifestEntry } from "@audita-reforma/dados";
import type { CoreErrorCode } from "../errors.js";
import type {
  AppliedConfirmation,
  AuditFinding,
  AuditNotice,
  DocumentType,
  TaxSummary,
} from "../types.js";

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
  /**
   * Quantidade máxima de ocorrências (achados e avisos) detalhadas no relatório do lote (padrão:
   * 200.000). O excedente entra nas somas e nos contadores, mas sem o detalhe.
   */
  readonly maxOccurrences: number;
}

export const DEFAULT_BATCH_LIMITS: BatchLimits = {
  maxFileBytes: 5 * 1024 * 1024,
  maxFiles: 5_000,
  maxTotalBytes: 250 * 1024 * 1024,
  maxOccurrences: 200_000,
};

export interface BatchInvoiceError {
  readonly code: BatchFileErrorCode;
  readonly message: string;
}

/** Nota cuja chave de acesso já apareceu no lote. */
export interface BatchInvoiceDuplicate {
  /** Primeiro arquivo com a mesma chave: é o que entra na soma do lote. */
  readonly file: string;
  /** Situação, quantidade de ocorrências e diferenças iguais às do primeiro arquivo. */
  readonly hasSameResult: boolean;
}

export interface BatchInvoiceReport {
  readonly filePath: string;
  readonly displayPath: string;
  readonly status: InvoiceAuditStatus;
  /** null quando o arquivo não pôde ser lido. */
  readonly documentType: DocumentType | null;
  readonly accessKey: string | null;
  readonly number: string | null;
  readonly series: string | null;
  readonly issuedAt: string | null;
  /** Data de competência (AAAA-MM-DD), que só a NFS-e tem. */
  readonly competenceDate: string | null;
  readonly issuerTaxId: string | null;
  readonly issuerTaxIdType: "CNPJ" | "CPF" | null;
  readonly issuerName: string | null;
  /** Achados e avisos detalhados; podem faltar os que passaram do limite do lote. */
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
  /** Total de achados e de avisos da nota, inclusive os omitidos. */
  readonly findingsCount: number;
  readonly noticesCount: number;
  /** Quantos dos achados são aviso, e não erro; ausente quando não há nenhum. */
  readonly warningsCount?: number;
  /** Quantos dos avisos (noticesCount) têm a natureza "warning"; ausente quando não há nenhum. */
  readonly warningNoticesCount?: number;
  /** Achados e avisos sem detalhe, porque o lote passou do limite de ocorrências. */
  readonly omittedOccurrences: number;
  readonly error: BatchInvoiceError | null;
  /** Resumo do IBS e da CBS; vazio quando o arquivo não pôde ser lido. */
  readonly taxes: readonly TaxSummary[];
  /** Soma líquida (encontrado - esperado) das diferenças no valor do IBS, em centavos (ver sumItemTaxDifferences). */
  readonly ibsDifferenceCents: bigint;
  /** Soma líquida (encontrado - esperado) das diferenças no valor da CBS, em centavos (ver sumItemTaxDifferences). */
  readonly cbsDifferenceCents: bigint;
  /** Soma das diferenças de IBS em valor absoluto, sem compensação. */
  readonly ibsAbsoluteDifferenceCents: bigint;
  /** Soma das diferenças de CBS em valor absoluto, sem compensação. */
  readonly cbsAbsoluteDifferenceCents: bigint;
  /** Respostas do usuário que atingiram a nota; ausente quando não há nenhuma. */
  readonly confirmations?: readonly AppliedConfirmation[];
  /** Preenchido por buildBatchReport quando a chave de acesso se repete no lote. */
  readonly duplicateOf: BatchInvoiceDuplicate | null;
}

export interface BatchSummary {
  readonly totalInvoices: number;
  readonly okCount: number;
  readonly divergentCount: number;
  readonly notCheckedCount: number;
  readonly errorCount: number;
  /** Arquivos com chave de acesso já vista no lote; também contam na situação de cada um. */
  readonly duplicateCount: number;
  /** Achados e avisos de todo o lote, inclusive os omitidos. */
  readonly totalOccurrences: number;
  /** Achados e avisos sem detalhe no relatório, por causa do limite de ocorrências. */
  readonly omittedOccurrences: number;
  /** As somas consideram cada chave de acesso uma única vez. */
  readonly totalIbsDifferenceCents: bigint;
  readonly totalCbsDifferenceCents: bigint;
  readonly totalIbsAbsoluteDifferenceCents: bigint;
  readonly totalCbsAbsoluteDifferenceCents: bigint;
}

export interface BatchAuditReport {
  readonly cliVersion: string;
  readonly coreVersion: string;
  readonly dataManifestVersion: number;
  readonly dataTables: readonly Pick<DataManifestEntry, "table" | "documentVersion" | "collectedAt">[];
  /** Limite de ocorrências detalhadas aplicado a este lote. */
  readonly occurrenceLimit: number;
  readonly summary: BatchSummary;
  readonly invoices: readonly BatchInvoiceReport[];
}
