import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildExportFilename, createExportPayload } from "../src/export-file";
import {
  WebBatchLimitError,
  auditWebFiles,
  filterInvoicesByStatus,
} from "../src/web-batch";
import type { WebInputFile } from "../src/web-batch";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURES_DIR = path.resolve(__dirname, "../../../fixtures");

function makeMemoryFile(name: string, content: string, options: { relativePath?: string; size?: number } = {}): WebInputFile {
  const bytes = Buffer.byteLength(content, "utf8");
  return {
    name,
    ...(options.relativePath ? { relativePath: options.relativePath } : {}),
    size: options.size ?? bytes,
    text: () => Promise.resolve(content),
  };
}

function loadAllFixturesAsWebFiles(): WebInputFile[] {
  return fs
    .readdirSync(FIXTURES_DIR)
    .filter((name) => /^nfe-.*\.xml$/.test(name))
    .map((name) => {
      const content = fs.readFileSync(path.join(FIXTURES_DIR, name), "utf8");
      return makeMemoryFile(name, content, { relativePath: `fixtures/${name}` });
    });
}

describe("@audita-reforma/web — conferência local em lote e exportação", () => {
  it("confere todas as 57 fixtures de fixtures/ com totais e diferenças IBS/CBS idênticos aos da CLI", async () => {
    const files = loadAllFixturesAsWebFiles();
    const progressCalls: number[] = [];

    const report = await auditWebFiles(files, {
      fromDirectory: true,
      yieldEvery: 0,
      onProgress: (p) => progressCalls.push(p.processed),
    });

    expect(progressCalls).toEqual(Array.from({ length: 57 }, (_, index) => index + 1));
    expect(report.summary.totalInvoices).toBe(57);
    expect(report.summary.okCount).toBe(7);
    expect(report.summary.divergentCount).toBe(28);
    expect(report.summary.notCheckedCount).toBe(22);
    expect(report.summary.errorCount).toBe(0);
    expect(report.summary.totalIbsDifferenceCents).toBe(66n);
    expect(report.summary.totalCbsDifferenceCents).toBe(2922n);

    expect(filterInvoicesByStatus(report.invoices, "todos")).toHaveLength(57);
    expect(filterInvoicesByStatus(report.invoices, "ok")).toHaveLength(7);
    expect(filterInvoicesByStatus(report.invoices, "divergencias")).toHaveLength(28);
    expect(filterInvoicesByStatus(report.invoices, "erro")).toHaveLength(0);
  });

  it("isola arquivo malformado, XXE, ZIP recusado e arquivo acima do limite sem derrubar o lote", async () => {
    const validXml = fs.readFileSync(path.join(FIXTURES_DIR, "nfe-valida.xml"), "utf8");
    const files: WebInputFile[] = [
      makeMemoryFile("01-valida.xml", validXml),
      makeMemoryFile("02-quebrada.xml", "<NFe><infNFe></NFe>"),
      makeMemoryFile(
        "03-xxe.xml",
        '<?xml version="1.0"?><!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><NFe>&x;</NFe>',
      ),
      makeMemoryFile("04-lote.zip", "PK\x03\x04zip-falso"),
      makeMemoryFile("05-grande.xml", "<NFe/>", { size: 6 * 1024 * 1024 }),
      makeMemoryFile("06-anotacao.txt", "ignorado quando vindo de pasta", {
        relativePath: "pasta/06-anotacao.txt",
      }),
    ];

    const report = await auditWebFiles(files, { fromDirectory: true, yieldEvery: 0 });
    expect(report.summary.totalInvoices).toBe(5);
    expect(report.summary.okCount).toBe(1);
    expect(report.summary.errorCount).toBe(4);
    expect(report.invoices.find((i) => i.displayPath === "01-valida.xml")?.status).toBe("ok");
    expect(report.invoices.find((i) => i.displayPath === "02-quebrada.xml")?.error?.code).toBe(
      "XML_MALFORMED",
    );
    expect(report.invoices.find((i) => i.displayPath === "03-xxe.xml")?.error?.code).toBe(
      "XML_DTD_FORBIDDEN",
    );
    expect(report.invoices.find((i) => i.displayPath === "04-lote.zip")?.error?.code).toBe(
      "ZIP_NOT_SUPPORTED",
    );
    expect(report.invoices.find((i) => i.displayPath === "05-grande.xml")?.error?.code).toBe(
      "FILE_TOO_LARGE",
    );
  });

  it("classifica nota com aviso NOT_CHECKED como nao_conferido sem contabilizar como divergência", async () => {
    const monoXml = `<?xml version="1.0" encoding="UTF-8"?>
<NFe xmlns="http://www.portalfiscal.inf.br/nfe">
  <infNFe Id="NFe51270100000000000191550010000000991000000099" versao="4.00">
    <ide><mod>55</mod><serie>1</serie><nNF>99</nNF><dhEmi>2027-01-15T10:00:00-04:00</dhEmi></ide>
    <emit><CNPJ>00000000000191</CNPJ><xNome>POSTO SINTETICO LTDA</xNome></emit>
    <det nItem="1">
      <prod><cProd>COMB-1</cProd><xProd>Combustível monofásico sintético</xProd></prod>
      <imposto>
        <IBSCBS>
          <CST>620</CST>
          <cClassTrib>620001</cClassTrib>
          <gIBSCBSMono><qBCMono>10.0000</qBCMono></gIBSCBSMono>
        </IBSCBS>
      </imposto>
    </det>
    <total><IBSCBSTot/></total>
  </infNFe>
</NFe>`;

    const report = await auditWebFiles([makeMemoryFile("mono.xml", monoXml)], { yieldEvery: 0 });
    expect(report.summary.notCheckedCount).toBe(1);
    expect(report.summary.divergentCount).toBe(0);
    expect(report.invoices[0]?.status).toBe("nao_conferido");
    expect(report.invoices[0]?.notices).toHaveLength(1);
  });

  it("impõe teto de quantidade de arquivos e volume total do lote", async () => {
    const f1 = makeMemoryFile("a.xml", "<NFe/>", { size: 40 });
    const f2 = makeMemoryFile("b.xml", "<NFe/>", { size: 40 });

    await expect(
      auditWebFiles([f1, f2], { limits: { maxFiles: 1 }, yieldEvery: 0 }),
    ).rejects.toMatchObject({
      name: "WebBatchLimitError",
      code: "BATCH_FILE_LIMIT_EXCEEDED",
    });

    await expect(
      auditWebFiles([f1, f2], { limits: { maxTotalBytes: 50 }, yieldEvery: 0 }),
    ).rejects.toBeInstanceOf(WebBatchLimitError);
  });

  it("exporta CSV (BOM + ';' + anti formula injection) e JSON idênticos ao padrão da CLI", async () => {
    const validXml = fs
      .readFileSync(path.join(FIXTURES_DIR, "nfe-valida.xml"), "utf8")
      .replace("EMPRESA SINTETICA MODELO LTDA", '=HYPERLINK("http://evil.invalid");"TESTE"');
    const cbsDivXml = fs.readFileSync(
      path.join(FIXTURES_DIR, "nfe-cr004-cbs-divergente.xml"),
      "utf8",
    );

    const report = await auditWebFiles(
      [makeMemoryFile("maliciosa.xml", validXml), makeMemoryFile("cr004.xml", cbsDivXml)],
      { yieldEvery: 0 },
    );

    const csvPayload = createExportPayload(report, "csv");
    expect(csvPayload.mimeType).toBe("text/csv;charset=utf-8");
    expect(csvPayload.parts.join("").startsWith("\uFEFF")).toBe(true);
    expect(csvPayload.parts.join("")).toContain(`"'=HYPERLINK(""http://evil.invalid"");""TESTE"""`);

    const jsonPayload = createExportPayload(report, "json");
    expect(jsonPayload.mimeType).toBe("application/json;charset=utf-8");
    const parsed = JSON.parse(jsonPayload.parts.join("")) as {
      schemaVersion: number;
      summary: { totalInvoices: number; totalCbsDifferenceCents: number };
    };
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.summary.totalInvoices).toBe(2);
    expect(parsed.summary.totalCbsDifferenceCents).toBe(60);

    expect(buildExportFilename("csv", new Date(2026, 11, 21))).toBe("audita-reforma-2026-12-21.csv");
    expect(buildExportFilename("json", new Date(2026, 11, 21))).toBe(
      "audita-reforma-2026-12-21.json",
    );
  });
});
