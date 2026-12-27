import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { BatchAuditReport } from "@audita-reforma/core";
import { InvoiceDetailPanel } from "../src/components/InvoiceDetailPanel";
import { InvoiceTable } from "../src/components/InvoiceTable";
import { auditWebFiles } from "../src/web-batch";

const FIXTURES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../fixtures",
);
const readFixture = (name: string) =>
  fs.readFileSync(path.join(FIXTURES_DIR, `${name}.xml`), "utf8");

function auditOne(content: string, maxOccurrences?: number): Promise<BatchAuditReport> {
  const file = { name: "a.xml", size: content.length, text: () => Promise.resolve(content) };
  return auditWebFiles([file], {
    yieldEvery: 0,
    ...(maxOccurrences !== undefined ? { limits: { maxOccurrences } } : {}),
  });
}

function renderDetail(report: BatchAuditReport): string {
  const [invoice] = report.invoices;
  return renderToStaticMarkup(
    createElement(InvoiceDetailPanel, {
      invoice: invoice!,
      occurrenceLimit: report.occurrenceLimit,
    }),
  );
}

const renderTable = (report: BatchAuditReport) =>
  renderToStaticMarkup(createElement(InvoiceTable, { report }));

const banner = (status: string, symbol: string, title: string, text: string) =>
  `<div class="detail-panel"><div class="invoice-status invoice-status--${status}"><span class="invoice-status__symbol" aria-hidden="true">${symbol}</span><div><h3 class="invoice-status__title">${title}</h3><p class="invoice-status__text">${text}</p></div></div>`;

describe("@audita-reforma/web — status geral no topo do detalhe", () => {
  it.each([
    [
      "conforme",
      "nfe-valida",
      banner("ok", "✓", "Nota conforme", "Nenhuma divergência nem aviso nas regras conferidas."),
    ],
    [
      "com divergência",
      "nfe-cr004-cbs-divergente",
      banner("divergencias", "!", "Nota com divergência", "1 divergência."),
    ],
    [
      "com divergência e aviso",
      "nfe-cr006-estorno-divergente",
      banner(
        "divergencias",
        "!",
        "Nota com divergência",
        "2 divergências e 1 parte não conferida.",
      ),
    ],
    [
      "não conferida",
      "nfe-reducao-base-informada",
      banner(
        "nao_conferido",
        "i",
        "Nota não conferida",
        "Nenhuma divergência encontrada, mas há 1 parte não conferida.",
      ),
    ],
    [
      "só com aviso em campo conferido",
      "nfse-cr109-saude-fora-do-anexo-iii",
      banner(
        "nao_conferido",
        "i",
        "Nota com aviso",
        "Nenhuma divergência encontrada, mas há 1 aviso.",
      ),
    ],
    [
      "de ajuste com o grupo, que é só aviso",
      "nfe-cr001-ajuste-com-ibscbs",
      banner(
        "nao_conferido",
        "i",
        "Nota com aviso",
        "Nenhuma divergência encontrada, mas há 1 aviso.",
      ),
    ],
    [
      "só com avisos NOT_CHECKED",
      "nfe-cr007-ibs-divergente",
      banner(
        "nao_conferido",
        "i",
        "Nota com aviso",
        "Nenhuma divergência encontrada, mas há 2 avisos.",
      ),
    ],
    [
      "com avisos e parte não conferida",
      "nfe-cr007-compra-municipio-divergente",
      banner(
        "nao_conferido",
        "i",
        "Nota não conferida",
        "Nenhuma divergência encontrada, mas há 2 avisos e 1 parte não conferida.",
      ),
    ],
    [
      "com divergência e aviso de total",
      "nfe-cr006-total-divergente",
      banner("divergencias", "!", "Nota com divergência", "2 divergências e 1 aviso."),
    ],
  ])("nota %s: a faixa é o primeiro elemento do detalhe", async (_label, fixture, expected) => {
    const html = renderDetail(await auditOne(readFixture(fixture)));
    expect(html.startsWith(expected)).toBe(true);
  });

  it("com os detalhes omitidos pelo limite do lote, a contagem continua certa", async () => {
    const html = renderDetail(await auditOne(readFixture("nfe-cr004-cbs-divergente"), 0));
    expect(html).toContain('<p class="invoice-status__text">1 divergência.</p>');
    expect(html).toContain("desta nota sem detalhe");
    const warned = renderDetail(await auditOne(readFixture("nfe-cr007-ibs-divergente"), 0));
    expect(warned).toContain("Nota com aviso</h3>");
    expect(warned).toContain("mas há 2 avisos.</p>");
  });
});

describe("@audita-reforma/web — selo da lista de notas", () => {
  const badge = (status: string, symbol: string, label: string) =>
    `<span class="status-badge status-badge--${status}"><span aria-hidden="true">${symbol}</span> ${label}</span>`;

  it.each([
    ["conforme", "nfe-valida", badge("ok", "✓", "OK")],
    ["com divergência", "nfe-cr004-cbs-divergente", badge("divergencias", "!", "DIVERGÊNCIAS")],
    [
      "com divergência e aviso",
      "nfe-cr006-total-divergente",
      badge("divergencias", "!", "DIVERGÊNCIAS"),
    ],
    ["não conferida", "nfe-reducao-base-informada", badge("nao_conferido", "i", "NÃO CONFERIDO")],
    [
      "com avisos e parte não conferida",
      "nfe-cr007-compra-municipio-divergente",
      badge("nao_conferido", "i", "NÃO CONFERIDO"),
    ],
    [
      "só com achado que é aviso",
      "nfe-cr001-ajuste-com-ibscbs",
      badge("nao_conferido", "i", "COM AVISO"),
    ],
    [
      "só com avisos NOT_CHECKED",
      "nfe-cr007-ibs-divergente",
      badge("nao_conferido", "i", "COM AVISO"),
    ],
  ])("nota %s", async (_label, fixture, expected) => {
    expect(renderTable(await auditOne(readFixture(fixture)))).toContain(expected);
  });

  it("a nota só com avisos continua na situação e na contagem de não conferidas", async () => {
    const report = await auditOne(readFixture("nfe-cr001-ajuste-com-ibscbs"));
    expect(report.invoices[0]?.status).toBe("nao_conferido");
    expect(report.summary.notCheckedCount).toBe(1);
    expect(renderTable(report)).toContain(
      'i Não conferidas <span class="filter-pill__count">1</span>',
    );
  });

  it("com os detalhes omitidos pelo limite do lote, o selo continua certo", async () => {
    const report = await auditOne(readFixture("nfe-cr007-ibs-divergente"), 0);
    expect(renderTable(report)).toContain(badge("nao_conferido", "i", "COM AVISO"));
  });
});

describe("@audita-reforma/web — arquivo que não é NF-e nem NFS-e nacional", () => {
  const SCOPE =
    "O Audita Reforma confere só NF-e, modelo 55, e NFS-e do padrão nacional, e não conferiu este arquivo.";

  it.each([
    [
      "NFC-e",
      readFixture("nfe-valida").replace("<mod>55</mod>", "<mod>65</mod>"),
      "Este arquivo é uma NFC-e (nota fiscal de consumidor), modelo 65.",
    ],
    [
      "CT-e",
      "<cteProc><CTe><infCte><ide><mod>57</mod></ide></infCte></CTe></cteProc>",
      "Este arquivo é um CT-e (conhecimento de transporte), modelo 57.",
    ],
    [
      "NFS-e de prefeitura",
      "<CompNfse><Nfse/></CompNfse>",
      "Este arquivo é de NFS-e (nota fiscal de serviço), mas não está no leiaute nacional, como o formato próprio de uma prefeitura ou o da NFS-e Via.",
    ],
    ["outro XML", "<relatorio/>", "Este arquivo é um XML, mas não é uma NF-e nem uma NFS-e."],
  ])("%s: diz o que é, sem mostrar código", async (_label, xml, description) => {
    const report = await auditOne(xml);
    expect(report.summary.errorCount).toBe(1);
    const detail = renderDetail(report);
    expect(detail).toBe(
      `${banner("erro", "×", "Arquivo não conferido", `${description} ${SCOPE}`)}</div>`,
    );
    const table = renderTable(report);
    expect(table).toContain("Não é NF-e nem NFS-e nacional");
    expect(detail + table).not.toContain("XML_");
  });

  it("os outros erros continuam com o código", async () => {
    const report = await auditOne("<NFe>");
    expect(renderTable(report)).toContain("Erro XML_MALFORMED");
    expect(renderDetail(report)).toContain('<span class="code-pill">XML_MALFORMED</span>');
  });
});
