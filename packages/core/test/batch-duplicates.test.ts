import { describe, expect, it } from "vitest";
import { auditNfeXml, buildBatchReport, createInvoiceReportFromAudit } from "../src/index.js";
import type { BatchAuditReport } from "../src/index.js";
import { buildGIbsCbs, buildNfe } from "./nfe-builder.js";

const KEY_A = "51261200000000000191550010000000011000000010";
const KEY_B = "51261200000000000191550010000000021000000020";

interface NoteOptions {
  readonly key: string | null;
  readonly ibsUfValue?: string;
  readonly cbsValue?: string;
}

function buildBatch(...notes: readonly NoteOptions[]): BatchAuditReport {
  return buildBatchReport(
    notes.map(({ key, ...values }, index) => {
      const xml = buildNfe({ cst: "000", cClassTrib: "000001", inner: buildGIbsCbs(values) });
      const id = key === null ? "" : ` Id="NFe${key}"`;
      const file = `nota-${index + 1}.xml`;
      return createInvoiceReportFromAudit(
        file,
        file,
        auditNfeXml(xml.replace("<infNFe ", `<infNFe${id} `)),
      );
    }),
  );
}

describe("lote com chave de acesso repetida", () => {
  it("soma a diferença uma vez e sinaliza as demais notas", () => {
    const { invoices, summary } = buildBatch(
      { key: KEY_A, ibsUfValue: "6.00" },
      { key: KEY_B, ibsUfValue: "2.00" },
      { key: KEY_A, ibsUfValue: "6.00" },
      { key: KEY_A, ibsUfValue: "6.00" },
    );
    expect(summary.totalIbsDifferenceCents).toBe(600n);
    expect(summary.totalIbsAbsoluteDifferenceCents).toBe(600n);
    expect(summary.duplicateCount).toBe(2);
    expect(invoices.map((invoice) => invoice.duplicateOf)).toEqual([
      null,
      null,
      { file: "nota-1.xml", hasSameResult: true },
      { file: "nota-1.xml", hasSameResult: true },
    ]);
    // A nota repetida continua na lista e nos contadores, que são por arquivo.
    expect(summary.totalInvoices).toBe(4);
    expect(summary.divergentCount).toBe(4);
    expect(invoices[2]?.ibsDifferenceCents).toBe(500n);
  });

  it("avisa quando a mesma chave tem resultado diferente em cada arquivo", () => {
    const { invoices, summary } = buildBatch(
      { key: KEY_A },
      { key: KEY_A, cbsValue: "12.00" },
    );
    expect(invoices[1]?.duplicateOf).toEqual({ file: "nota-1.xml", hasSameResult: false });
    expect(summary.totalCbsDifferenceCents).toBe(0n);
    expect(summary.divergentCount).toBe(2);
  });

  it("não trata notas sem chave como repetidas", () => {
    const { summary } = buildBatch(
      { key: null, ibsUfValue: "6.00" },
      { key: null, ibsUfValue: "6.00" },
    );
    expect(summary.duplicateCount).toBe(0);
    expect(summary.totalIbsDifferenceCents).toBe(1000n);
  });
});

describe("soma absoluta do lote", () => {
  it("mostra as diferenças que se compensam na soma líquida", () => {
    const { invoices, summary } = buildBatch(
      { key: KEY_A, ibsUfValue: "6.00", cbsValue: "14.00" },
      { key: KEY_B, ibsUfValue: "0.50", cbsValue: "4.00" },
    );
    expect(summary).toMatchObject({
      totalIbsDifferenceCents: 450n,
      totalIbsAbsoluteDifferenceCents: 550n,
      totalCbsDifferenceCents: 0n,
      totalCbsAbsoluteDifferenceCents: 1000n,
    });
    expect(invoices[1]).toMatchObject({
      ibsDifferenceCents: -50n,
      ibsAbsoluteDifferenceCents: 50n,
      cbsDifferenceCents: -500n,
      cbsAbsoluteDifferenceCents: 500n,
    });
  });
});
