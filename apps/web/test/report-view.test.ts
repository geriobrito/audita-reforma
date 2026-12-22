import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { BatchAuditReport } from "@audita-reforma/core";
import { BatchSummaryCards } from "../src/components/BatchSummaryCards";
import { InvoiceDetailPanel } from "../src/components/InvoiceDetailPanel";
import { InvoiceTable } from "../src/components/InvoiceTable";
import { createExportPayload, exportReport } from "../src/export-file";
import { auditWebFiles } from "../src/web-batch";

const FIXTURES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../fixtures");
const divergent = fs.readFileSync(path.join(FIXTURES_DIR, "nfe-cr004-cbs-divergente.xml"), "utf8");
const OTHER_KEY = "51261200000000000191550010000000991000000990";

/** Três arquivos: a diferença de +0,60, uma cópia da mesma nota e outra nota com −0,60. */
function auditBatch(maxOccurrences?: number): Promise<BatchAuditReport> {
  const opposite = divergent
    .replace(/Id="NFe\d{44}"/, `Id="NFe${OTHER_KEY}"`)
    .replaceAll("<vCBS>1.50</vCBS>", "<vCBS>0.30</vCBS>");
  const files = [divergent, divergent, opposite].map((content, index) => ({
    name: `nota-${index + 1}.xml`,
    size: content.length,
    text: () => Promise.resolve(content),
  }));
  return auditWebFiles(files, {
    yieldEvery: 0,
    ...(maxOccurrences !== undefined ? { limits: { maxOccurrences } } : {}),
  });
}

function renderSummary(report: BatchAuditReport): string {
  const noop = () => undefined;
  return renderToStaticMarkup(
    createElement(BatchSummaryCards, { report, onExportCsv: noop, onExportJson: noop, onClear: noop }),
  );
}

describe("@audita-reforma/web — exportação", () => {
  it("devolve mensagem, sem lançar exceção, quando a exportação falha", async () => {
    const report = await auditBatch();
    const failing = () => {
      throw new RangeError("Invalid string length");
    };
    expect(exportReport(report, "json", failing)).toBe(
      "Não foi possível gerar o arquivo JSON. O resultado da conferência continua na tela: tente de novo, use o outro formato ou divida o lote.",
    );
    expect(exportReport(report, "csv", failing)).toContain("arquivo CSV");
    expect(exportReport(report, "csv", () => undefined)).toBeNull();
  });

  it("entrega o arquivo em partes para o Blob", async () => {
    const payload = createExportPayload(await auditBatch(), "json");
    expect(Array.isArray(payload.parts)).toBe(true);
    const text = await new Blob([...payload.parts], { type: payload.mimeType }).text();
    expect((JSON.parse(text) as { schemaVersion: number }).schemaVersion).toBe(2);
  });
});

describe("@audita-reforma/web — somas, nota repetida e detalhes omitidos", () => {
  it("mostra a soma líquida e a absoluta, sem somar a nota repetida", async () => {
    const report = await auditBatch();
    expect(report.summary.totalCbsDifferenceCents).toBe(0n);
    const html = renderSummary(report);
    expect(html).toMatch(/Diferença líquida da CBS<\/span><strong[^>]*>R\$ 0,00</);
    expect(html).toMatch(/Diferença absoluta da CBS<\/span><strong[^>]*>R\$ 1,20</);
    expect(html).toMatch(/Repetidas<\/span><strong[^>]*>1</);
    expect(html).not.toContain("sem detalhe");
  });

  it("sinaliza a nota repetida na tabela e no detalhe", async () => {
    const report = await auditBatch();
    const table = renderToStaticMarkup(createElement(InvoiceTable, { report }));
    expect(table.match(/repeated-tag/g)).toHaveLength(1);
    const detail = (index: number) =>
      renderToStaticMarkup(
        createElement(InvoiceDetailPanel, {
          invoice: report.invoices[index]!,
          occurrenceLimit: report.occurrenceLimit,
        }),
      );
    expect(detail(0)).not.toContain("Chave de acesso repetida");
    expect(detail(1)).toContain("Chave de acesso repetida: já consta em nota-1.xml.");
  });

  it("avisa os detalhes omitidos sem dizer que a nota não tem divergência", async () => {
    const report = await auditBatch(0);
    expect(renderSummary(report)).toContain("do lote sem detalhe");
    expect(renderToStaticMarkup(createElement(InvoiceTable, { report }))).not.toContain(
      "Sem divergências",
    );
    const detail = renderToStaticMarkup(
      createElement(InvoiceDetailPanel, {
        invoice: report.invoices[0]!,
        occurrenceLimit: report.occurrenceLimit,
      }),
    );
    expect(detail).toContain("desta nota sem detalhe");
    expect(detail).not.toContain("Nenhuma divergência encontrada");
  });
});
