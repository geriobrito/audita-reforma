import {
  CORE_VERSION,
  CoreError,
  DEFAULT_BATCH_LIMITS,
  auditXml,
  createBatchCollector,
  createErrorInvoiceReport,
  createInvoiceReportFromAudit,
} from "@audita-reforma/core";
import type {
  BatchAuditReport,
  BatchInvoiceReport,
  BatchLimits,
  InvoiceAuditStatus,
} from "@audita-reforma/core";

export const WEB_VERSION = "0.6.0";

export type StatusFilter = "todos" | InvoiceAuditStatus;

export interface WebInputFile {
  readonly name: string;
  readonly relativePath?: string;
  readonly size: number;
  readonly text: () => Promise<string>;
}

export type WebBatchLimitErrorCode = "BATCH_FILE_LIMIT_EXCEEDED" | "BATCH_SIZE_LIMIT_EXCEEDED";

export class WebBatchLimitError extends Error {
  readonly code: WebBatchLimitErrorCode;

  constructor(code: WebBatchLimitErrorCode, message: string) {
    super(message);
    this.name = "WebBatchLimitError";
    this.code = code;
  }
}

export interface WebBatchProgress {
  readonly processed: number;
  readonly total: number;
}

export interface AuditWebFilesOptions {
  readonly limits?: Partial<BatchLimits>;
  readonly fromDirectory?: boolean;
  readonly onProgress?: (progress: WebBatchProgress) => void;
  /** Cede à thread da UI a cada N arquivos (0 desabilita, útil em testes). */
  readonly yieldEvery?: number;
}

function getExtension(name: string): string {
  const idx = name.lastIndexOf(".");
  if (idx <= 0) {
    return "";
  }
  return name.slice(idx).toLowerCase();
}

function normalizeDisplayPath(file: WebInputFile): string {
  const raw = file.relativePath && file.relativePath.trim().length > 0 ? file.relativePath : file.name;
  return raw.replace(/\\/g, "/").replace(/^\/+/, "");
}

function compareDisplayPaths(a: string, b: string): number {
  const cmp = a.localeCompare(b, "en");
  if (cmp !== 0) {
    return cmp;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

function formatLimitBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mib = Math.round((bytes / (1024 * 1024)) * 10) / 10;
    return `${mib} MiB`;
  }
  return `${bytes} bytes`;
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

export function browserFileToWebInput(file: File, relativePathOverride?: string): WebInputFile {
  const webkitRel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  const rel = relativePathOverride ?? (webkitRel && webkitRel.length > 0 ? webkitRel : undefined);
  return {
    name: file.name,
    ...(rel ? { relativePath: rel } : {}),
    size: file.size,
    text: () => file.text(),
  };
}

/**
 * Confere um lote de arquivos localmente (no navegador ou em testes Node) aplicando
 * exatamente os mesmos limites de segurança, regras CR001–CR007 e formato de relatório da CLI.
 */
export async function auditWebFiles(
  files: readonly WebInputFile[],
  options: AuditWebFilesOptions = {},
): Promise<BatchAuditReport> {
  const limits: BatchLimits = {
    maxFileBytes: options.limits?.maxFileBytes ?? DEFAULT_BATCH_LIMITS.maxFileBytes,
    maxFiles: options.limits?.maxFiles ?? DEFAULT_BATCH_LIMITS.maxFiles,
    maxTotalBytes: options.limits?.maxTotalBytes ?? DEFAULT_BATCH_LIMITS.maxTotalBytes,
    maxOccurrences: options.limits?.maxOccurrences ?? DEFAULT_BATCH_LIMITS.maxOccurrences,
  };
  const fromDirectory = options.fromDirectory === true;
  const yieldEvery = options.yieldEvery ?? 25;

  // Ordenação determinística por caminho exibido
  const prepared = files
    .map((file) => ({
      file,
      displayPath: normalizeDisplayPath(file),
      ext: getExtension(file.name),
    }))
    .sort((a, b) => compareDisplayPaths(a.displayPath, b.displayPath));

  // Filtra extensões irrelevantes quando vieram de pasta (igual à CLI), preservando .xml e .zip
  const candidates = prepared.filter((item) => {
    if (item.ext === ".xml" || item.ext === ".zip") {
      return true;
    }
    return !fromDirectory;
  });

  if (candidates.length > limits.maxFiles) {
    throw new WebBatchLimitError(
      "BATCH_FILE_LIMIT_EXCEEDED",
      `Limite de segurança excedido: o lote possui ${candidates.length} arquivos (máximo permitido: ${limits.maxFiles}).`,
    );
  }

  let accumulatedBytes = 0;
  for (const item of candidates) {
    if (item.ext === ".xml" && item.file.size <= limits.maxFileBytes) {
      if (accumulatedBytes + item.file.size > limits.maxTotalBytes) {
        throw new WebBatchLimitError(
          "BATCH_SIZE_LIMIT_EXCEEDED",
          `Volume total do lote excede o limite máximo permitido de ${formatLimitBytes(limits.maxTotalBytes)}.`,
        );
      }
      accumulatedBytes += item.file.size;
    }
  }

  const batch = createBatchCollector(limits.maxOccurrences);
  const total = candidates.length;

  for (let idx = 0; idx < total; idx += 1) {
    const { file, displayPath, ext } = candidates[idx]!;

    if (ext === ".zip") {
      batch.add(
        createErrorInvoiceReport(
          displayPath,
          displayPath,
          "ZIP_NOT_SUPPORTED",
          "Arquivos ZIP ainda não são suportados nesta versão; descompacte os XMLs em uma pasta e tente novamente.",
        ),
      );
    } else if (ext !== ".xml") {
      batch.add(
        createErrorInvoiceReport(
          displayPath,
          displayPath,
          "UNSUPPORTED_FILE_TYPE",
          `Tipo de arquivo não suportado (${ext || "sem extensão"}); selecione arquivos XML de NF-e ou NFS-e (.xml).`,
        ),
      );
    } else if (file.size > limits.maxFileBytes) {
      batch.add(
        createErrorInvoiceReport(
          displayPath,
          displayPath,
          "FILE_TOO_LARGE",
          `Arquivo excede o limite máximo permitido de ${formatLimitBytes(limits.maxFileBytes)}.`,
        ),
      );
    } else {
      try {
        const xmlText = await file.text();
        const result = auditXml(xmlText, { maxXmlBytes: limits.maxFileBytes });
        batch.add(createInvoiceReportFromAudit(displayPath, displayPath, result));
      } catch (err) {
        if (err instanceof CoreError) {
          batch.add(
            createErrorInvoiceReport(displayPath, displayPath, err.code, err.message),
          );
        } else {
          batch.add(
            createErrorInvoiceReport(
              displayPath,
              displayPath,
              "FILE_READ_ERROR",
              "Não foi possível ler ou interpretar este arquivo XML.",
            ),
          );
        }
      }
    }

    options.onProgress?.({ processed: idx + 1, total });
    if (yieldEvery > 0 && (idx + 1) % yieldEvery === 0 && idx + 1 < total) {
      await yieldToMainThread();
    }
  }

  return batch.build(WEB_VERSION || CORE_VERSION);
}

export function filterInvoicesByStatus(
  invoices: readonly BatchInvoiceReport[],
  filter: StatusFilter,
): readonly BatchInvoiceReport[] {
  if (filter === "todos") {
    return invoices;
  }
  return invoices.filter((invoice) => invoice.status === filter);
}
