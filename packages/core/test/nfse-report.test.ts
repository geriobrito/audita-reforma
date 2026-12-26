import { describe, expect, it } from "vitest";
import {
  auditNfeXml,
  auditNfseXml,
  buildBatchReport,
  createErrorInvoiceReport,
  createInvoiceReportFromAudit,
  describeBatchImpact,
  formatReportAsCsv,
  formatReportAsJson,
} from "../src/index.js";
import { DEFAULT_TOTAL, buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import { buildNfse } from "./nfse-builder.js";
import type { NfseOptions } from "./nfse-builder.js";

const toInvoice = (options: NfseOptions, file = "nfse.xml") =>
  createInvoiceReportFromAudit(file, file, auditNfseXml(buildNfse(options)));
const NFE = createInvoiceReportFromAudit(
  "nfe.xml",
  "nfe.xml",
  auditNfeXml(
    buildNfe({ cst: "000", cClassTrib: "000001", inner: buildGIbsCbs(), total: DEFAULT_TOTAL }),
  ),
);

describe("NFS-e no relatório do lote", () => {
  it("classifica a situação como na NF-e", () => {
    expect(toInvoice({}).status).toBe("ok");
    expect(toInvoice({ cbs: { value: "8.72" } }).status).toBe("divergencias");
    expect(toInvoice({ simplesOption: "3" }).status).toBe("nao_conferido");
  });

  it("identifica o documento e a competência no JSON", () => {
    const report = buildBatchReport([
      NFE,
      toInvoice({}),
      createErrorInvoiceReport("x.xml", "x.xml", "FILE_READ_ERROR", "XML inválido"),
    ]);
    const json = JSON.parse(formatReportAsJson(report)) as {
      schemaVersion: number;
      invoices: { document: { type: string | null; competenceDate: string | null } }[];
    };
    expect(json.schemaVersion).toBe(2);
    expect(json.invoices.map(({ document }) => [document.type, document.competenceDate])).toEqual([
      ["NF-e", null],
      ["NFS-e", "2026-12-15"],
      [null, null],
    ]);
  });

  it("identifica o documento e a competência no fim do CSV, antes da causa, da rejeição e da natureza", () => {
    const report = buildBatchReport([NFE, toInvoice({ cbs: { value: "8.72" } })]);
    const lines = formatReportAsCsv(report).trim().split("\r\n");
    expect(lines[0]).toMatch(
      /;o_que_fazer;tipo_documento;data_competencia;causa;rejeicao;situacao_rejeicao;natureza$/,
    );
    expect(lines[1]).toMatch(/;"NF-e";;;;;$/);
    expect(lines[2]).toMatch(
      /;"CR104";.*;"NFS-e";"2026-12-15";1;"E1582 \(Anexo I da NFS-e\)";"sem_data";"divergencia"$/,
    );
    expect(lines[3]).toMatch(/^;.*"fundamentacao".*;;;;;$/);
  });

  it("nota repetida soma uma vez só", () => {
    const wrong = { cbs: { value: "8.72" } };
    const { summary } = buildBatchReport([toInvoice(wrong, "a.xml"), toInvoice(wrong, "b.xml")]);
    expect(summary).toMatchObject({ duplicateCount: 1, totalCbsDifferenceCents: 100n });
  });
});

describe("impacto em reais da NFS-e", () => {
  it("soma as diferenças de valor sem contar duas vezes o total do IBS", () => {
    // Recalculado: UF 0,86 e município 0,00. O total da nota (2,00) passa em 1,14.
    const invoice = toInvoice({
      uf: { value: "1.86" },
      ibsTotal: "2.00",
      cbs: { value: "6.72" },
    });
    expect(invoice.findings.map(({ ruleCode }) => ruleCode)).toEqual(["CR104", "CR105", "CR106"]);
    expect(invoice).toMatchObject({ ibsDifferenceCents: 114n, cbsDifferenceCents: -100n });
  });

  it("não soma o total da nota nem a base", () => {
    const invoice = toInvoice({
      base: "1000.00",
      uf: { value: "1.00" },
      cbs: { value: "9.00" },
      total: "1100.00",
    });
    expect(invoice.findings.map(({ ruleCode }) => ruleCode)).toEqual(["CR106", "CR108"]);
    expect(invoice).toMatchObject({ ibsDifferenceCents: 0n, cbsDifferenceCents: 0n });
  });

  it("avisa que a base divergente pode aumentar o impacto", () => {
    const wrongBase = {
      base: "1000.00",
      uf: { value: "1.00" },
      cbs: { value: "9.00" },
    };
    const impact = describeBatchImpact(buildBatchReport([toInvoice(wrongBase), NFE]));
    expect(impact?.headline).toContain("no que foi possível conferir");
    expect(impact?.caveats).toEqual([
      "1 NFS-e tem base de cálculo divergente, que não entra na soma: o impacto dela pode ser maior.",
    ]);
  });
});
