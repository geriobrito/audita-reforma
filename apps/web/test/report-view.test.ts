import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ACTION_GUIDANCE, getFindingScope, getNoticeScope } from "@audita-reforma/core";
import type { BatchAuditReport, TaxName } from "@audita-reforma/core";
import { BatchSummaryCards } from "../src/components/BatchSummaryCards";
import { InvoiceDetailPanel } from "../src/components/InvoiceDetailPanel";
import { InvoiceTable } from "../src/components/InvoiceTable";
import { createExportPayload, exportReport } from "../src/export-file";
import { auditWebFiles } from "../src/web-batch";

const FIXTURES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../fixtures",
);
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
    createElement(BatchSummaryCards, {
      report,
      onExportCsv: noop,
      onExportJson: noop,
      onClear: noop,
    }),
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

/** Mesmo escape do React para texto. */
function escapeHtml(text: string): string {
  return renderToStaticMarkup(createElement("i", null, text)).slice(3, -4);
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
    expect(html).toContain("Impacto não calculado: nenhum arquivo do lote pôde ser conferido.");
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
    expect(detail).toContain('aria-label="CBS: Com divergência"');
    expect(detail).not.toContain("Nenhuma divergência na CBS");
  });
});

describe("@audita-reforma/web — cartão por tributo no detalhe da nota", () => {
  const CAUSES = "Divergências por causa";
  const DOCUMENT_NOTICES = /(?:Avisos da|Não conferido na) nota inteira \(/;

  async function renderDetails(...names: readonly string[]): Promise<readonly string[]> {
    const report = await auditFixtures(...names);
    return report.invoices.map((invoice) =>
      renderToStaticMarkup(
        createElement(InvoiceDetailPanel, { invoice, occurrenceLimit: report.occurrenceLimit }),
      ),
    );
  }

  /** Conteúdo do cartão de um tributo. */
  function card(html: string, tax: TaxName): string {
    return (
      new RegExp(`<section class="tax-card" aria-label="${tax}: .*?</section>`).exec(html)?.[0] ??
      ""
    );
  }

  /** Causas da nota, cada uma com os seus achados e avisos. */
  function listCauses(html: string): readonly string[] {
    const list = /<ol class="cause-list">(.*?)<\/ol>/.exec(html)?.[1] ?? "";
    return list.split('<li class="cause">').slice(1);
  }

  const countFields = (cause: string) => (cause.match(/<li class="finding"/g) ?? []).length;

  const statusOf = (html: string, tax: TaxName) =>
    /aria-label="(?:IBS|CBS): ([^"]*)"/.exec(card(html, tax))?.[1];

  function valueRow(html: string, label: string): readonly string[] {
    const start = html.indexOf(`<dt>${label}</dt>`);
    return start < 0
      ? []
      : [...html.slice(start, html.indexOf("</div>", start)).matchAll(/<dd>([^<]*)<\/dd>/g)].map(
          (cell) => cell[1] ?? "",
        );
  }

  it("nota conforme: dois cartões enxutos, sem seções de divergência ou aviso", async () => {
    const [html = ""] = await renderDetails("nfe-valida");
    expect(statusOf(html, "IBS")).toBe("Conforme");
    expect(statusOf(html, "CBS")).toBe("Conforme");
    expect(valueRow(card(html, "IBS"), "Alíquota")).toEqual(["UF 0,1000%", "Município 0,0000%"]);
    expect(valueRow(card(html, "CBS"), "Alíquota")).toEqual(["0,9000%"]);
    for (const tax of ["IBS", "CBS"] as const) {
      expect(valueRow(card(html, tax), "Valor recalculado")).toEqual(
        valueRow(card(html, tax), "Valor destacado"),
      );
    }
    expect(html).toContain("Nenhuma divergência no IBS.");
    expect(html).toContain("Nenhuma divergência na CBS.");
    expect(html).not.toContain("<h4");
    expect(html).not.toContain(CAUSES);
    expect(html).not.toMatch(DOCUMENT_NOTICES);
  });

  it("a rejeição prevista vem entre a mensagem e o que fazer, só em achado que a tem", async () => {
    const [html = ""] = await renderDetails("nfe-reducao-divergente");
    const findings = html.split('<li class="finding">').slice(1);
    const codes = findings.map(
      (finding) => /<strong>Rejeição prevista:<\/strong> (\d+) \(/.exec(finding)?.[1] ?? null,
    );
    expect(codes).toEqual(["1063", null, "1034", null, "1046"]);
    const [first = ""] = findings;
    const position = first.indexOf("Rejeição prevista:");
    expect(position).toBeGreaterThan(first.indexOf('class="finding-message"'));
    expect(position).toBeLessThan(first.indexOf("O que fazer:"));
    expect(first).toContain("em produção desde 10/11/2025</p>");
  });

  it("o que fazer vem antes da fundamentação", async () => {
    const [html = ""] = await renderDetails("nfe-cr004-cbs-divergente");
    const position = html.indexOf("O que fazer:");
    expect(position).toBeGreaterThan(html.indexOf('class="finding-message"'));
    expect(position).toBeLessThan(html.indexOf("Fundamentação:"));
  });

  it("valor errado em nota de 2025: o cartão não diz que a diferença é só tolerância", async () => {
    const early = divergent.replace("2026-12-15T", "2025-12-15T");
    const file = { name: "nota.xml", size: early.length, text: () => Promise.resolve(early) };
    const render = (report: BatchAuditReport) =>
      renderToStaticMarkup(
        createElement(InvoiceDetailPanel, {
          invoice: report.invoices[0]!,
          occurrenceLimit: report.occurrenceLimit,
        }),
      );
    const html = render(await auditWebFiles([file], { yieldEvery: 0 }));
    expect(statusOf(html, "CBS")).toBe("Não conferido em parte");
    expect(card(html, "CBS")).toContain("Há aviso que atinge a CBS: veja as causas acima.");
    // O mesmo texto da nota de 2026: só os centavos que nenhum achado aponta são tolerância.
    expect(card(html, "CBS")).toContain("Parte da diferença está dentro da tolerância");
    expect(card(html, "CBS")).not.toContain("Diferença dentro da tolerância");
    // Sem todos os avisos, não dá para saber de onde vem a diferença.
    const omitted = render(
      await auditWebFiles([file], { yieldEvery: 0, limits: { maxOccurrences: 0 } }),
    );
    expect(card(omitted, "CBS")).not.toContain("tolerância");
  });

  it("divergência num tributo só muda apenas o cartão dele", async () => {
    const [onlyCbs = "", onlyIbs = ""] = await renderDetails(
      "nfe-cr004-cbs-divergente",
      "nfe-cr005-ibs-divergente",
    );
    expect([statusOf(onlyCbs, "IBS"), statusOf(onlyCbs, "CBS")]).toEqual([
      "Conforme",
      "Com divergência",
    ]);
    expect(card(onlyCbs, "CBS")).toContain(
      "Há divergência que atinge a CBS: veja as causas acima.",
    );
    expect(card(onlyCbs, "CBS")).toContain("Parte da diferença está dentro da tolerância");
    expect(card(onlyCbs, "IBS")).not.toContain("Há divergência");
    expect([statusOf(onlyIbs, "IBS"), statusOf(onlyIbs, "CBS")]).toEqual([
      "Com divergência",
      "Conforme",
    ]);
    expect(card(onlyIbs, "CBS")).not.toContain("Há divergência");
  });

  it("a mesma falha nos dois tributos é uma causa só, com todos os campos e um impacto", async () => {
    const [html = ""] = await renderDetails("nfe-reducao-divergente");
    expect(html).toContain("5 divergências em 1 causa.");
    const causes = listCauses(html);
    expect(causes).toHaveLength(1);
    expect(causes[0]).toContain("Causa 1: Redução de alíquota diferente da tabela oficial</h4>");
    expect(causes[0]).toContain('<span class="cause__place">Item 1</span>');
    expect(causes[0]).toContain(
      "Diferença entre o destacado e o recalculado: IBS -R$ 0,40 | CBS -R$ 3,60 | Total -R$ 4,00",
    );
    expect(countFields(causes[0]!)).toBe(5);
    expect(causes[0]).toContain("<dt>Esperado</dt><dd>60,0000%</dd>");
    expect(causes[0]).toContain("<dt>Diferença</dt><dd>não se aplica</dd>");
    for (const tax of ["IBS", "CBS"] as const) {
      expect(statusOf(html, tax)).toBe("Com divergência");
      expect(card(html, tax)).toContain("veja as causas acima.");
      expect(card(html, tax)).not.toContain('class="finding"');
      expect(valueRow(card(html, tax), "Alíquota efetiva (com redução)")).not.toEqual([]);
    }
  });

  it("problemas diferentes ficam em causas separadas, sem título inventado", async () => {
    const [html = ""] = await renderDetails("nfe-cr003-cclasstrib-incompativel");
    expect(html).toContain("2 divergências em 2 causas.");
    const causes = listCauses(html);
    expect(causes.map(countFields)).toEqual([1, 1]);
    expect(causes[0]).toContain("Causa 1</h4>");
    expect(causes[1]).toContain("Causa 2</h4>");
    expect(causes[1]).toContain('<span class="cause__place">Item 2</span>');
    // A tabela diz o que é aceito, não qual código a operação deveria ter.
    for (const cause of causes) {
      expect(cause).toContain("<dt>A regra aceita</dt>");
      expect(cause).not.toContain("<dt>Esperado</dt>");
      expect(cause).toContain("Esta causa não entra na soma do impacto em reais.");
    }
  });

  it("aviso ligado à causa aparece dentro dela", async () => {
    const [html = ""] = await renderDetails("nfe-simples-puro-com-regime-regular");
    const [cause = ""] = listCauses(html);
    expect(cause).toContain("Avisos (1)");
    expect(cause).toContain("<code>gIBSCBS</code>");
    expect(html.split("Avisos (")).toHaveLength(2);
    expect(html).not.toContain("Não conferido (");
    expect(html).not.toMatch(DOCUMENT_NOTICES);
  });

  it("avisos e não conferido em listas separadas, com o que cada uma quer dizer", async () => {
    // Em ordem alfabética, como o relatório.
    const [reducer = "", mixed = "", onlyWarnings = ""] = await renderDetails(
      "nfe-calendario-compra-governamental-redutor-divergente",
      "nfe-cr007-compra-municipio-divergente",
      "nfe-cr007-ibs-divergente",
    );
    // O que atinge os dois tributos fica na nota inteira, e o cartão avisa.
    const position = reducer.indexOf("Avisos da nota inteira (1)");
    expect(position).toBeGreaterThan(reducer.lastIndexOf("</section>"));
    expect(position).toBeLessThan(reducer.indexOf("Não conferido na nota inteira (1)"));
    expect(reducer).toContain("não basta para dizer que é erro. Não conta como divergência.");
    expect(reducer).toContain("Não aponta problema na nota nem conta como divergência.");
    const ibs = card(reducer, "IBS");
    expect(ibs).toContain("Há aviso da nota inteira que atinge o IBS: veja abaixo.");
    expect(ibs).toContain("Há parte não conferida da nota inteira que atinge o IBS: veja abaixo.");

    // O que atinge um só fica no cartão dele.
    expect(card(mixed, "IBS")).toContain("Avisos (2)");
    expect(card(mixed, "IBS")).not.toContain("Há aviso da nota inteira");
    expect(mixed).toContain("Não conferido na nota inteira (1)");
    expect(mixed).not.toContain("Avisos da nota inteira");

    expect(statusOf(onlyWarnings, "IBS")).toBe("Com aviso");
    expect(statusOf(onlyWarnings, "CBS")).toBe("Conforme");
    expect(onlyWarnings).not.toContain("ão conferid");
  });

  it("parte não conferida: status em amarelo e motivo na nota inteira", async () => {
    const [html = ""] = await renderDetails("nfe-calendario-tributada-janeiro-2027");
    for (const tax of ["IBS", "CBS"] as const) {
      expect(statusOf(html, tax)).toBe("Não conferido em parte");
      expect(card(html, tax)).toContain("status-badge--nao_conferido");
      expect(card(html, tax)).toContain("veja abaixo.");
      expect(card(html, tax)).not.toContain("Nenhuma divergência");
    }
    expect(html.search(DOCUMENT_NOTICES)).toBeGreaterThan(html.lastIndexOf("</section>"));
  });

  it("as causas vêm antes dos cartões, que apontam para elas", async () => {
    const details = await renderDetails(
      "nfe-cr001-sem-ibscbs",
      "nfe-cr006-total-divergente",
      "nfe-cr002-cst-invalido",
    );
    // Só na nota com o total da base divergente, que é aviso, a lista junta divergências e avisos.
    const mixed = details.filter((html) => html.includes("Divergências e avisos por causa"));
    expect(mixed).toHaveLength(1);
    expect(mixed[0]).toContain("vBCIBSCBS");
    for (const html of details) {
      const position = html.search(/Divergências (?:e avisos )?por causa/);
      expect(position).toBeGreaterThan(-1);
      expect(position).toBeLessThan(html.indexOf('class="tax-card"'));
      expect(card(html, "IBS")).toContain("Há divergência que atinge o IBS: veja as causas acima.");
      expect(card(html, "CBS")).toContain("Há divergência que atinge a CBS: veja as causas acima.");
    }
    expect(card(details[0]!, "IBS")).toContain("A nota não traz IBS no grupo");
  });

  it("diferimento: mostra o valor diferido e o que não foi recalculado", async () => {
    const [missing = "", valid = ""] = await renderDetails(
      "nfe-diferimento-ausente",
      "nfe-diferimento-valida",
    );
    expect(valueRow(card(valid, "CBS"), "Valor diferido")).toEqual(["R$ 3,60"]);
    // O percentual não tem fonte oficial: nenhum cartão verde, e o motivo na nota inteira.
    expect(statusOf(valid, "IBS")).toBe("Não conferido em parte");
    expect(statusOf(valid, "CBS")).toBe("Não conferido em parte");
    expect(valid).toContain("percentual informado na nota (100,0000%)");
    expect(valid).toContain("valores sem fonte oficial para comparar");
    expect(valueRow(card(missing, "CBS"), "Valor recalculado")[0]).toMatch(/^Não recalculado/);
    expect(statusOf(missing, "CBS")).toBe("Com divergência, não conferido em parte");
  });

  it("redução da base: aviso só no cartão do tributo reduzido", async () => {
    const [html = ""] = await renderDetails("nfe-reducao-base-informada");
    expect(statusOf(html, "IBS")).toBe("Conforme");
    expect(statusOf(html, "CBS")).toBe("Não conferido em parte");
    expect(valueRow(card(html, "CBS"), "Redução da base (informada)")).toEqual(["R$ 6.000,00"]);
    expect(card(html, "CBS")).toContain("Não conferido (1)");
    expect(card(html, "IBS")).not.toContain("gRedBC");
    expect(html).not.toMatch(DOCUMENT_NOTICES);
  });

  it("NFS-e: mostra a competência e não fala em itens nem em total da NF-e", async () => {
    const [missing = "", wrongIbs = "", wrongBase = "", valid = ""] = await renderDetails(
      "nfse-valida-1.02",
      "nfse-cr105-ibs-divergente",
      "nfse-cr108-base-divergente",
      "nfse-cr101-sem-destaque",
    );
    expect(valid).toContain("NFS-e nacional, competência 15/12/2026");
    expect(statusOf(valid, "IBS")).toBe("Conforme");
    expect(valueRow(card(valid, "CBS"), "Valor recalculado")).toEqual(["R$ 7,72"]);
    for (const html of [wrongIbs, wrongBase]) {
      expect(html).toContain("1 divergência em 1 causa.");
      expect(listCauses(html)[0]).toContain('<span class="cause__place">NFS-e</span>');
    }
    expect(missing).toContain("A nota não traz valores de CBS no grupo <code>IBSCBS</code>.");
    for (const html of [valid, wrongIbs, wrongBase, missing]) {
      expect(html).not.toMatch(/somam os itens|por item|Total da nota/);
    }
  });

  it("NBS que não combina com o cClassTrib: aviso, sem falar em divergência", async () => {
    const [html = ""] = await renderDetails("nfse-cr109-saude-fora-do-anexo-iii");
    expect(html).toContain("Avisos por causa");
    expect(html).toContain("1 aviso em 1 causa.");
    expect(html).toContain('<span class="severity-tag severity-tag--warning">aviso</span>');
    expect(html).toContain('<span class="code-pill code-pill--warning">CR109</span>');
    expect(html).toContain("A regra aceita");
    expect(html).toContain("não mostra qual deles está errado");
    expect(html).toContain(
      'href="https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm#anexo3"',
    );
    expect(html).not.toContain("Divergências por causa");
    for (const tax of ["IBS", "CBS"] as const) {
      expect(statusOf(html, tax)).toBe("Não conferido em parte");
      expect(card(html, tax)).toContain("Há aviso que atinge");
      expect(card(html, tax)).not.toContain("Há divergência");
    }
  });

  it("divergência e aviso na mesma nota: conta cada um à parte", async () => {
    const xml = fs
      .readFileSync(path.join(FIXTURES_DIR, "nfse-cr109-saude-fora-do-anexo-iii.xml"), "utf8")
      .replace("<vCBS>3.09</vCBS>", "<vCBS>7.72</vCBS>");
    const file = { name: "a.xml", size: xml.length, text: () => Promise.resolve(xml) };
    const report = await auditWebFiles([file], { yieldEvery: 0 });
    const html = renderToStaticMarkup(
      createElement(InvoiceDetailPanel, { invoice: report.invoices[0]!, occurrenceLimit: 10 }),
    );
    expect(html).toContain("1 divergência e 1 aviso.");
    expect(html).toContain("Divergências e avisos por causa");
    expect(html).toContain("1 divergência e 1 aviso em 2 causas.");
    expect(card(html, "CBS")).toContain("Há divergência que atinge a CBS");
    expect(card(html, "IBS")).not.toContain("Há divergência");
    const table = renderToStaticMarkup(createElement(InvoiceTable, { report }));
    expect(table).toContain("1 divergência · 1 aviso");
  });

  it("em todas as fixtures, cada achado e aviso aparece uma vez e nunca sob cartão verde", async () => {
    const names = fs
      .readdirSync(FIXTURES_DIR)
      .filter((name) => /\.xml$/.test(name))
      .map((name) => name.replace(/\.xml$/, ""));
    const report = await auditFixtures(...names);
    for (const invoice of report.invoices) {
      const html = renderToStaticMarkup(
        createElement(InvoiceDetailPanel, { invoice, occurrenceLimit: report.occurrenceLimit }),
      );
      const count = (pattern: RegExp) => (html.match(pattern) ?? []).length;
      expect(count(/<li class="finding"/g), invoice.displayPath).toBe(invoice.findings.length);
      expect(count(/<li><strong>/g), invoice.displayPath).toBe(invoice.notices.length);

      // O texto é o do núcleo, uma vez por ocorrência, e a orientação geral aparece uma vez por nota.
      const shown = [
        ...html.matchAll(/<p class="action-line"><strong>O que fazer:<\/strong> (.*?)<\/p>/g),
      ];
      const actions = [...invoice.findings, ...invoice.notices].map(({ action }) =>
        escapeHtml(action),
      );
      expect(shown.map((match) => match[1]).sort(), invoice.displayPath).toEqual(actions.sort());
      expect(html.split(escapeHtml(ACTION_GUIDANCE)), invoice.displayPath).toHaveLength(
        actions.length > 0 ? 2 : 1,
      );

      const scopes = [
        ...invoice.findings.map(getFindingScope),
        ...invoice.notices.map(getNoticeScope),
      ];
      for (const tax of ["IBS", "CBS"] as const) {
        const isReached = scopes.some((scope) => scope.tax === null || scope.tax === tax);
        expect(card(html, tax).includes("status-badge--ok"), invoice.displayPath).toBe(!isReached);
      }
    }
  });
});
