import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  auditNfeXml,
  buildBatchReport,
  createErrorInvoiceReport,
  createInvoiceReportFromAudit,
  describeBatchImpact,
  sumItemTaxDifferences,
} from "../src/index.js";
import type { BatchImpact, BatchInvoiceReport } from "../src/index.js";

const FIXTURES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../fixtures",
);

const read = (name: string) => fs.readFileSync(path.join(FIXTURES_DIR, `${name}.xml`), "utf8");
const toInvoice = (name: string, xml = read(name)) =>
  createInvoiceReportFromAudit(name, name, auditNfeXml(xml));
const fileError = (name: string) =>
  createErrorInvoiceReport(name, name, "FILE_READ_ERROR", "XML inválido");

function impactOf(...invoices: readonly BatchInvoiceReport[]): BatchImpact {
  const impact = describeBatchImpact(buildBatchReport(invoices));
  expect(impact).not.toBeNull();
  return impact!;
}

const amounts = (impact: BatchImpact) =>
  impact.rows.map(({ label, net, absolute }) => `${label} ${net} | ${absolute}`);

const NO_DIFFERENCE = {
  ibsDifferenceCents: 0n,
  cbsDifferenceCents: 0n,
  ibsAbsoluteDifferenceCents: 0n,
  cbsAbsoluteDifferenceCents: 0n,
};

const OUTSIDE_SUM =
  "divergência que não entra na soma, como grupo ausente, código inválido, total divergente ou alíquota nominal errada.";

describe("impacto em reais do lote", () => {
  it("lote misto: soma só as divergências de valor e diz o que ficou de fora", () => {
    const impact = impactOf(
      toInvoice("nfe-valida"),
      toInvoice("nfe-cr004-cbs-divergente"), // CBS +0,60
      toInvoice("nfe-reducao-ausente"), // IBS +1,20 e CBS +10,80
      toInvoice("nfe-cr005-ibs-divergente"), // IBS +0,30
      toInvoice("nfe-diferimento-indevido"), // CBS −9,00
      toInvoice("nfe-compra-governamental-reducao-zerada"), // +0,36 e +37,62, com aviso
      toInvoice("nfe-cr001-sem-ibscbs"),
      toInvoice("nfe-cr006-total-divergente"),
      toInvoice("nfe-cr007-compra-estado-2028"),
      fileError("ruim.xml"),
    );
    expect(amounts(impact)).toEqual([
      "IBS +R$ 1,86 | R$ 1,86",
      "CBS +R$ 40,02 | R$ 58,02",
      "Total +R$ 41,88 | R$ 59,88",
    ]);
    expect(impact.headline).toBe(
      "Na soma líquida, as notas destacaram R$ 41,88 a mais que o recalculado.",
    );
    expect(impact.explanation).toBe(
      "É a diferença entre o destacado nas notas e o recalculado pelas regras, só nas 5 notas com divergência de valor. Não indica economia nem crédito.",
    );
    expect(impact.caveats).toEqual([
      "1 nota não conferida ficou fora da soma.",
      `2 notas têm ${OUTSIDE_SUM}`,
      "1 nota com divergência também tem partes não conferidas.",
      "1 arquivo com erro não pôde ser conferido.",
    ]);
  });

  it("valor errado em nota anterior a 2026 é aviso: a diferença aparece, mas não soma", () => {
    const [current, early] = ["2026-12-15", "2025-12-15"].map((date) =>
      toInvoice(
        "nfe-reducao-ausente",
        read("nfe-reducao-ausente").replace("2026-12-15T", `${date}T`),
      ),
    );
    expect(current?.status).toBe("divergencias");
    expect(early).toMatchObject({ status: "nao_conferido", ...NO_DIFFERENCE });
    const listCents = (invoice?: BatchInvoiceReport) =>
      invoice?.findings.flatMap(({ field, differenceCents }) =>
        differenceCents === undefined ? [] : [[field, differenceCents]],
      );
    expect(listCents(current)?.length).toBeGreaterThan(0);
    expect(listCents(early)).toEqual(listCents(current));
    expect(sumItemTaxDifferences(early!.findings, "warning")).toEqual(
      sumItemTaxDifferences(current!.findings),
    );

    const impact = impactOf(early!, toInvoice("nfe-cr004-cbs-divergente"));
    expect(amounts(impact)[2]).toBe("Total +R$ 0,60 | R$ 0,60");
    expect(impact.explanation).toContain("só na nota com divergência de valor.");
    expect(impact.caveats).toEqual(["1 nota não conferida ficou fora da soma."]);
  });

  it("nota com divergência e só avisos não tem parte por conferir", () => {
    const invoice = toInvoice("nfe-cr001-simples-2027-sem-gibscbs");
    expect(invoice).toMatchObject({ noticesCount: 1, warningNoticesCount: 1 });
    expect(impactOf(invoice).caveats).toEqual([`1 nota tem ${OUTSIDE_SUM}`]);
  });

  it("achado que é aviso não soma; a diferença dele sai só quando pedida", () => {
    const { findings } = toInvoice("nfe-cr004-cbs-divergente");
    const warnings = findings.map((finding) => ({ ...finding, severity: "warning" as const }));
    expect(sumItemTaxDifferences(findings).cbsDifferenceCents).toBe(60n);
    expect(sumItemTaxDifferences(warnings)).toEqual(NO_DIFFERENCE);
    expect(sumItemTaxDifferences(warnings, "warning")).toEqual(sumItemTaxDifferences(findings));
  });

  it("lote limpo: zero, sem ressalva", () => {
    const impact = impactOf(toInvoice("nfe-valida"), toInvoice("nfe-nao-tributada-valida"));
    expect(amounts(impact)).toEqual([
      "IBS R$ 0,00 | R$ 0,00",
      "CBS R$ 0,00 | R$ 0,00",
      "Total R$ 0,00 | R$ 0,00",
    ]);
    expect(impact.headline).toBe("Nenhuma divergência de valor encontrada.");
    expect(impact.explanation).toBe(
      "É a diferença entre o destacado nas notas e o recalculado pelas regras. Não indica economia nem crédito.",
    );
    expect(impact.caveats).toEqual([]);
  });

  it("lote só com não conferidas: zero com ressalva, sem dizer que está certo", () => {
    const impact = impactOf(
      toInvoice("nfe-cr007-compra-estado-2028"),
      toInvoice("nfe-calendario-tributada-janeiro-2027"),
    );
    expect(amounts(impact).at(-1)).toBe("Total R$ 0,00 | R$ 0,00");
    expect(impact.headline).toBe(
      "Nenhuma divergência no valor do IBS e da CBS dos itens ou serviços, no que foi possível conferir.",
    );
    expect(impact.caveats).toEqual(["2 notas não conferidas ficaram fora da soma."]);
  });

  it("grupo IBS/CBS ausente: o zero não passa por nota certa", () => {
    const impact = impactOf(toInvoice("nfe-cr001-sem-ibscbs"));
    expect(impact.headline).toContain("no que foi possível conferir");
    expect(impact.caveats).toEqual([`1 nota tem ${OUTSIDE_SUM}`]);
  });

  it("imposto destacado a menos", () => {
    const impact = impactOf(toInvoice("nfe-diferimento-indevido"));
    expect(amounts(impact)[2]).toBe("Total -R$ 9,00 | R$ 9,00");
    expect(impact.headline).toBe(
      "Na soma líquida, as notas destacaram R$ 9,00 a menos que o recalculado.",
    );
    expect(impact.explanation).toContain("só na nota com divergência de valor.");
  });

  it("diferenças que se compensam não somem: IBS e CBS com sinais opostos", () => {
    const base = toInvoice("nfe-valida");
    const impact = impactOf({
      ...base,
      status: "divergencias",
      ibsDifferenceCents: 500n,
      ibsAbsoluteDifferenceCents: 500n,
      cbsDifferenceCents: -500n,
      cbsAbsoluteDifferenceCents: 500n,
    });
    expect(amounts(impact)).toEqual([
      "IBS +R$ 5,00 | R$ 5,00",
      "CBS -R$ 5,00 | R$ 5,00",
      "Total R$ 0,00 | R$ 10,00",
    ]);
    expect(impact.headline).toContain("se anulam na líquida");
  });

  it("nota repetida entra uma vez, e valores altos saem no padrão brasileiro", () => {
    const large = {
      ...toInvoice("nfe-cr004-cbs-divergente"),
      cbsDifferenceCents: 123_456_789_012n,
      cbsAbsoluteDifferenceCents: 123_456_789_012n,
    };
    const impact = impactOf(large, { ...large, displayPath: "copia.xml" });
    expect(amounts(impact)[2]).toBe("Total +R$ 1.234.567.890,12 | R$ 1.234.567.890,12");
    expect(impact.explanation).toContain("só na nota com divergência de valor.");
  });

  it("sem nenhum arquivo lido não há número; lote vazio não tem impacto", () => {
    const impact = impactOf(fileError("a.xml"), fileError("b.xml"));
    expect(impact).toEqual({
      rows: [],
      headline: "Impacto não calculado: nenhum arquivo do lote pôde ser conferido.",
      explanation: null,
      caveats: [],
    });
    expect(describeBatchImpact(buildBatchReport([]))).toBeNull();
  });

  it("o limite de detalhes não muda o impacto nem as ressalvas", () => {
    const invoices = [
      toInvoice("nfe-compra-governamental-reducao-zerada"),
      toInvoice("nfe-cr007-compra-estado-2028"),
    ];
    expect(describeBatchImpact(buildBatchReport(invoices, "teste", 0))).toEqual(
      impactOf(...invoices),
    );
  });
});
