import { formatReportAsCsv, formatReportAsJson } from "@audita-reforma/core";
import type { BatchAuditReport } from "@audita-reforma/core";

export function buildExportFilename(format: "csv" | "json", now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `audita-reforma-${year}-${month}-${day}.${format}`;
}

export function createExportPayload(
  report: BatchAuditReport,
  format: "csv" | "json",
): { readonly filename: string; readonly content: string; readonly mimeType: string } {
  if (format === "csv") {
    return {
      filename: buildExportFilename("csv"),
      content: formatReportAsCsv(report, { includeBom: true }),
      mimeType: "text/csv;charset=utf-8",
    };
  }
  return {
    filename: buildExportFilename("json"),
    content: formatReportAsJson(report),
    mimeType: "application/json;charset=utf-8",
  };
}

/**
 * Gera download 100% local via Blob + ObjectURL (sem nenhuma chamada de rede).
 */
export function downloadReportLocally(report: BatchAuditReport, format: "csv" | "json"): void {
  const { filename, content, mimeType } = createExportPayload(report, format);
  const blob = new Blob([content], { type: mimeType });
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
