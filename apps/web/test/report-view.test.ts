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

/** Valores líquido e absoluto de uma linha do impacto. */
function impactRow(html: string, label: string): readonly string[] {
  const row = new RegExp(`<th scope="row">${label}</th>((?:<td>[^<]*</td>)+)`).exec(html);
  return [...(row?.[1] ?? "").matchAll(/<td>([^<]*)<\/td>/g)].map((cell) => cell[1] ?? "");
}

function auditFixtures(...names: readonly string[]): Promise<BatchAuditReport> {
  const files = names.map((name) => {
    const content = fs.readFileSync(path.join(FIXTURES_DIR, `${name}.xml`), "utf8");
    return { name: `${name}.xml`, size: content.length, text: () => Promise.resolve(content) };
  });
  return auditWebFiles(files, { yieldEvery: 0 });
}

describe("@audita-reforma/web — impacto em reais", () => {
  const INCOMPLETE = "O impacto pode estar incompleto:";

  it("lote misto: IBS, CBS e total antes dos contadores, com o que ficou de fora", async () => {
    const html = renderSummary(
      await auditFixtures(
        "nfe-valida",
        "nfe-reducao-ausente",
        "nfe-cr001-sem-ibscbs",
        "nfe-cr007-compra-estado-2028",
      ),
    );
    expect(impactRow(html, "IBS")).toEqual(["+R$ 1,20", "R$ 1,20"]);
    expect(impactRow(html, "CBS")).toEqual(["+R$ 10,80", "R$ 10,80"]);
    expect(impactRow(html, "Total")).toEqual(["+R$ 12,00", "R$ 12,00"]);
    expect(html).toContain("as notas destacaram R$ 12,00 a mais que o recalculado.");
    expect(html).toContain("Não indica economia nem crédito.");
    expect(html).toContain(INCOMPLETE);
    expect(html).toContain("<li>1 nota não conferida ficou fora da soma.</li>");
    expect(html).toContain("<li>1 nota tem divergência que não entra na soma,");
    expect(html.indexOf("Impacto das divergências")).toBeLessThan(html.indexOf("Total de notas"));
  });

  it("lote limpo: zero, sem ressalva", async () => {
    const html = renderSummary(await auditFixtures("nfe-valida"));
    expect(impactRow(html, "Total")).toEqual(["R$ 0,00", "R$ 0,00"]);
    expect(html).toContain("Nenhuma divergência de valor encontrada.");
    expect(html).not.toContain(INCOMPLETE);
  });

  it("lote só com não conferidas: zero com ressalva", async () => {
    const html = renderSummary(await auditFixtures("nfe-cr007-compra-estado-2028"));
    expect(impactRow(html, "Total")).toEqual(["R$ 0,00", "R$ 0,00"]);
    expect(html).toContain("no que foi possível conferir.");
    expect(html).toContain(INCOMPLETE);
  });

  it("sem nenhum arquivo lido não mostra tabela de valores", async () => {
    const files = [{ name: "ruim.xml", size: 5, text: () => Promise.resolve("<NFe>") }];
    const html = renderSummary(await auditWebFiles(files, { yieldEvery: 0 }));
    expect(html).toContain("Impacto não calculado: nenhum arquivo do lote pôde ser lido.");
    expect(html).not.toContain("<table");
  });

  it("a tabela tem nome e cabeçalhos para leitor de tela", async () => {
    const html = renderSummary(await auditFixtures("nfe-valida"));
    expect(html).toContain('<h3 id="impact-heading"');
    expect(html).toContain('<table class="impact__table" aria-labelledby="impact-heading">');
    expect(html.match(/<th scope="col">/g)).toHaveLength(3);
    expect(html.match(/<th scope="row">/g)).toHaveLength(3);
  });
});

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
    expect(impactRow(html, "CBS")).toEqual(["R$ 0,00", "R$ 1,20"]);
    expect(impactRow(html, "Total")).toEqual(["R$ 0,00", "R$ 1,20"]);
    expect(html).toContain("se anulam na líquida");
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
