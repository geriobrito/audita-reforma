import { generateReportCsv, generateReportJson } from "@audita-reforma/core";
import type { BatchAuditReport } from "@audita-reforma/core";

export type ExportFormat = "csv" | "json";

export function buildExportFilename(format: ExportFormat, now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `audita-reforma-${year}-${month}-${day}.${format}`;
}

export function createExportPayload(
  report: BatchAuditReport,
  format: ExportFormat,
): { readonly filename: string; readonly parts: readonly string[]; readonly mimeType: string } {
  if (format === "csv") {
    return {
      filename: buildExportFilename("csv"),
      parts: [...generateReportCsv(report, { includeBom: true })],
      mimeType: "text/csv;charset=utf-8",
    };
  }
  return {
    filename: buildExportFilename("json"),
    parts: [...generateReportJson(report)],
    mimeType: "application/json;charset=utf-8",
  };
}

/**
 * Gera download 100% local via Blob + ObjectURL (sem nenhuma chamada de rede). O Blob recebe o
 * relatório em partes: em lote grande, ele não caberia em uma única string.
 */
export function downloadReportLocally(report: BatchAuditReport, format: ExportFormat): void {
  const { filename, parts, mimeType } = createExportPayload(report, format);
  const blob = new Blob([...parts], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Revoga o Blob URL logo após acionar o download
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Exporta o relatório e devolve a mensagem de erro, ou null se deu certo. Nunca lança exceção:
 * uma falha na exportação não pode derrubar o resultado que já está na tela.
 */
export function exportReport(
  report: BatchAuditReport,
  format: ExportFormat,
  download: (report: BatchAuditReport, format: ExportFormat) => void = downloadReportLocally,
): string | null {
  try {
    download(report, format);
    return null;
  } catch {
    return `Não foi possível gerar o arquivo ${format.toUpperCase()}. O resultado da conferência continua na tela: tente de novo, use o outro formato ou divida o lote.`;
  }
}
