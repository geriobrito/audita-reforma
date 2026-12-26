import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  auditNfeXml,
  auditXml,
  buildBatchReport,
  createInvoiceReportFromAudit,
  formatReportAsJson,
  getFindingScope,
  getNoticeScope,
} from "../src/index.js";
import type { AuditResult, TaxName, TaxStatus, TaxSummary } from "../src/index.js";
import { buildGIbsCbs, buildNfe } from "./nfe-builder.js";

const FIXTURES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../fixtures",
);
const FIXTURES = fs.readdirSync(FIXTURES_DIR).filter((name) => /\.xml$/.test(name));

const auditFixture = (name: string): AuditResult =>
  auditXml(fs.readFileSync(path.join(FIXTURES_DIR, name), "utf8"));

function taxOf(result: AuditResult, tax: TaxName): TaxSummary {
  const summary = result.taxes.find((item) => item.tax === tax);
  expect(summary).toBeDefined();
  return summary!;
}

describe("situação do IBS e da CBS na nota", () => {
  it.each<[string, TaxStatus, TaxStatus]>([
    ["nfe-valida", "conforme", "conforme"],
    ["nfe-nao-tributada-valida", "conforme", "conforme"],
    ["nfe-cr004-cbs-divergente", "conforme", "divergencia"],
    ["nfe-cr005-ibs-divergente", "divergencia", "conforme"],
    ["nfe-aliquota-nominal-divergente", "conforme", "divergencia"],
    ["nfe-reducao-divergente", "divergencia", "divergencia"],
    // O percentual de diferimento não tem fonte oficial para comparar.
    ["nfe-diferimento-valida", "nao_conferido_parcial", "nao_conferido_parcial"],
    // A redução da base depende da nota de aquisição.
    ["nfe-reducao-base-informada", "conforme", "nao_conferido_parcial"],
    // Sem gDif obrigatório o tributo não é recalculado.
    ["nfe-diferimento-ausente", "divergencia_parcial", "divergencia_parcial"],
    // Grupo ausente e totais atingem os tributos, mesmo sem achado no item.
    ["nfe-cr001-sem-ibscbs", "divergencia", "divergencia"],
    ["nfe-cr006-total-divergente", "divergencia", "divergencia"],
    ["nfe-cr002-cst-invalido", "divergencia_parcial", "divergencia_parcial"],
    // É aviso, e o conteúdo do grupo não é conferido.
    ["nfe-cr001-ajuste-com-ibscbs", "nao_conferido", "nao_conferido"],
    ["nfe-compra-governamental-reducao-zerada", "divergencia_parcial", "divergencia_parcial"],
    ["nfe-cr007-compra-estado-2027", "nao_conferido_parcial", "nao_conferido_parcial"],
    ["nfe-calendario-tributada-janeiro-2027", "nao_conferido_parcial", "nao_conferido_parcial"],
    ["nfe-data-emissao-ilegivel", "nao_conferido_parcial", "nao_conferido_parcial"],
    ["nfe-cr001-importacao-sem-ibscbs", "nao_conferido", "nao_conferido"],
    ["nfe-simples-puro", "nao_conferido", "nao_conferido"],
    // Há aviso, mas nada ficou sem conferir.
    ["nfe-cr001-simples-2027-sem-gibscbs", "divergencia", "divergencia"],
    ["nfe-cr007-ibs-divergente", "aviso", "conforme"],
    ["nfse-cr106-total-divergente", "aviso", "aviso"],
    // Um aviso e um grupo que não é recalculado.
    [
      "nfe-calendario-compra-governamental-redutor-divergente",
      "nao_conferido_parcial",
      "nao_conferido_parcial",
    ],
    ["nfse-valida-1.02", "conforme", "conforme"],
    ["nfse-nao-tributada", "conforme", "conforme"],
    ["nfse-cr101-sem-destaque", "divergencia", "divergencia"],
    ["nfse-cr102-cst-inexistente", "divergencia_parcial", "divergencia_parcial"],
    ["nfse-cr104-cbs-divergente", "conforme", "divergencia"],
    ["nfse-cr105-ibs-divergente", "divergencia", "conforme"],
    // A incompatibilidade entre a NBS e o cClassTrib é aviso: não prova divergência no valor.
    ["nfse-cr109-saude-fora-do-anexo-iii", "nao_conferido_parcial", "nao_conferido_parcial"],
    ["nfse-educacao-lista-parcial", "nao_conferido_parcial", "nao_conferido_parcial"],
    ["nfse-creche-fontes-divergentes", "nao_conferido_parcial", "nao_conferido_parcial"],
    ["nfse-saude-anexo-iii", "conforme", "conforme"],
    ["nfse-simples-nacional", "nao_conferido", "nao_conferido"],
    ["nfse-sem-pis-cofins", "nao_conferido_parcial", "nao_conferido_parcial"],
  ])("%s: IBS %s, CBS %s", (fixture, ibs, cbs) => {
    const result = auditFixture(`${fixture}.xml`);
    expect(result.taxes.map(({ tax, status }) => [tax, status])).toEqual([
      ["IBS", ibs],
      ["CBS", cbs],
    ]);
  });

  it("nenhuma fixture tem tributo conforme com achado ou aviso que o atinja, nem o contrário", () => {
    expect(FIXTURES.length).toBeGreaterThan(50);
    for (const name of FIXTURES) {
      const result = auditFixture(name);
      for (const { tax, status, recalculatedCents } of result.taxes) {
        const reaches = (scope: { readonly tax: TaxName | null }) =>
          scope.tax === null || scope.tax === tax;
        const occurrences =
          result.findings.filter((item) => reaches(getFindingScope(item))).length +
          result.notices.filter((item) => reaches(getNoticeScope(item))).length;
        expect([name, tax, status === "conforme"]).toEqual([name, tax, occurrences === 0]);
        if (status === "conforme") {
          expect(recalculatedCents).not.toBeNull();
        }
      }
    }
  });

  it("aviso de um tributo só não muda o outro", () => {
    const audit = (issuedAt: string, rates: Parameters<typeof buildGIbsCbs>[0]) =>
      auditNfeXml(
        buildNfe({
          cst: "000",
          cClassTrib: "000001",
          issuedAt: `${issuedAt}T12:00:00-03:00`,
          inner: buildGIbsCbs(rates),
        }),
      );
    const statuses = (result: AuditResult) =>
      result.notices.map((notice) => `${notice.group} ${notice.tax ?? "nota"}`);

    // 2028: só a CBS está sem alíquota oficial. 2029: as duas. Bimestre adiado: as duas.
    const transition = { ibsUfRate: "0.0500", ibsMunRate: "0.0500", cbsRate: "1.0000" };
    expect(statuses(audit("2028-06-15", transition))).toEqual(["pCBS CBS"]);
    expect(statuses(audit("2029-06-15", transition))).toEqual(["pCBS nota"]);
    expect(statuses(audit("2027-01-15", transition))).toEqual(["pCBS nota"]);
    expect(
      statuses(audit("2027-06-15", { ...transition, cbsRate: "10.4000", ibsMunRate: "0.0000" })),
    ).toEqual(["pIBSMun IBS"]);
  });
});

describe("valores do IBS e da CBS na nota", () => {
  it("soma os itens e mostra o recalculado ao lado do destacado", () => {
    const result = auditFixture("nfe-cr004-cbs-divergente.xml");
    const ibs = taxOf(result, "IBS");
    const cbs = taxOf(result, "CBS");
    expect(ibs.itemCount).toBe(2);
    expect(ibs.recalculatedCents).toBe(ibs.declaredCents);
    // Um item diverge em R$ 0,60; o outro difere em R$ 0,01, dentro da tolerância.
    expect(cbs.declaredCents - cbs.recalculatedCents!).toBe(61n);
    expect(ibs.baseCents).toBe(cbs.baseCents);
    expect(ibs.rates.map(({ label }) => label)).toEqual(["UF", "Município"]);
    expect(cbs.rates).toEqual([
      { label: null, nominal: { values: [9_000], distinctCount: 1 }, effective: null },
    ]);
  });

  it("em todas as fixtures, destacado menos recalculado difere da soma do lote só pela tolerância", () => {
    for (const name of FIXTURES) {
      const result = auditFixture(name);
      const invoice = createInvoiceReportFromAudit(name, name, result);
      for (const { tax, declaredCents, recalculatedCents, itemCount } of result.taxes) {
        if (recalculatedCents === null) {
          continue;
        }
        const reported = tax === "IBS" ? invoice.ibsDifferenceCents : invoice.cbsDifferenceCents;
        const gap = Number(declaredCents - recalculatedCents - reported);
        // Um centavo por parcela: vIBSUF e vIBSMun no IBS, vCBS na CBS.
        expect(Math.abs(gap), name).toBeLessThanOrEqual(itemCount * (tax === "IBS" ? 2 : 1));
      }
    }
  });

  it("traz alíquota efetiva e valor diferido quando existem", () => {
    const cbs = taxOf(auditFixture("nfe-diferimento-valida.xml"), "CBS");
    expect(cbs.rates[0]?.effective).toEqual({ values: [3_600], distinctCount: 1 });
    expect(cbs.deferralCents).toBe(360n);
    expect(cbs.declaredCents).toBe(0n);
    expect(cbs.recalculatedCents).toBe(0n);
  });

  it("sem gDif obrigatório não informa valor recalculado", () => {
    const cbs = taxOf(auditFixture("nfe-diferimento-ausente.xml"), "CBS");
    expect(cbs.recalculatedCents).toBeNull();
    expect(cbs.recalculatedItemCount).toBeLessThan(cbs.itemCount);
  });

  it("lista até três alíquotas distintas e diz quantas são", () => {
    const rates = ["0.9000", "0.8000", "0.7000", "0.6000"];
    const item = (rate: string, index: number) =>
      `<det nItem="${index + 1}"><prod><CFOP>5102</CFOP></prod><imposto><IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib>${buildGIbsCbs({ cbsRate: rate })}</IBSCBS></imposto></det>`;
    const xml = buildNfe({ cst: "000", cClassTrib: "000001" }).replace(
      /<det .*<\/det>/,
      rates.map(item).join(""),
    );
    expect(taxOf(auditNfeXml(xml), "CBS").rates[0]?.nominal).toEqual({
      values: [6_000, 7_000, 8_000],
      distinctCount: 4,
    });
  });
});

describe("resumo por tributo no relatório do lote", () => {
  it("não depende do limite de detalhes", () => {
    const invoice = createInvoiceReportFromAudit(
      "a.xml",
      "a.xml",
      auditFixture("nfe-reducao-divergente.xml"),
    );
    const [limited] = buildBatchReport([invoice], "teste", 0).invoices;
    expect(limited?.findings).toEqual([]);
    expect(limited?.taxes.map(({ status }) => status)).toEqual(["divergencia", "divergencia"]);
  });

  it("não aparece no JSON", () => {
    const invoice = createInvoiceReportFromAudit(
      "a.xml",
      "a.xml",
      auditFixture("nfe-cr007-homologacao-aliquotas-2027.xml"),
    );
    const [parsed] = (
      JSON.parse(formatReportAsJson(buildBatchReport([invoice]))) as {
        invoices: { notices: object[] }[];
      }
    ).invoices;
    expect(parsed).not.toHaveProperty("taxes");
    expect(Object.keys(parsed!.notices[0]!)).toEqual([
      "code",
      "itemNumber",
      "group",
      "message",
      "action",
      "kind",
    ]);
  });
});
