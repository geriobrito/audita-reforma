import { describe, expect, it } from "vitest";
import {
  auditNfeXml,
  buildBatchReport,
  createInvoiceReportFromAudit,
  formatReportAsCsv,
  formatReportAsJson,
} from "../src/index.js";
import { DEFAULT_TOTAL, buildGIbsCbs, buildNfe } from "./nfe-builder.js";

const HUGE = "Z".repeat(50_000);
const VALID_KEY = "51261200000000000191550010000000011000000010";
const ALPHANUMERIC_KEY = "51261212ABC34501DE3555001000000001100000001X".replace(/X$/, "0");

const valid = buildNfe({
  cst: "000",
  cClassTrib: "000001",
  inner: buildGIbsCbs(),
  total: DEFAULT_TOTAL,
});

function readMeta(options: { id?: string; ide?: string; emit?: string }) {
  let xml = valid;
  if (options.id !== undefined) {
    xml = xml.replace("<infNFe ", `<infNFe Id="${options.id}" `);
  }
  xml = xml.replace("</ide>", `${options.ide ?? ""}</ide>`);
  xml = xml.replace("</emit>", `${options.emit ?? ""}</emit>`);
  return auditNfeXml(xml).document;
}

describe("valor bruto do XML no relatório", () => {
  it("não repete o modelo do documento quando ele não tem o formato oficial", () => {
    const audit = (model: string) => () =>
      auditNfeXml(valid.replace("<mod>55</mod>", `<mod>${model}</mod>`));
    expect(audit("65")).toThrow("Este arquivo é uma NFC-e (nota fiscal de consumidor), modelo 65.");
    expect(audit(HUGE)).toThrow(
      /^O modelo informado neste arquivo está fora do formato oficial\. O Audita Reforma confere só NF-e, modelo 55, e NFS-e do padrão nacional, e não conferiu este arquivo\.$/,
    );
  });

  it("não repete CST, cClassTrib e cCredPres fora do formato oficial", () => {
    const xml = buildNfe({
      cst: HUGE,
      cClassTrib: `${HUGE}1`,
      inner:
        buildGIbsCbs() +
        `<gCredPresOper><vBCCredPres>1.00</vBCCredPres><cCredPres>${HUGE}</cCredPres></gCredPresOper>`,
    });
    const result = auditNfeXml(xml);
    expect(result.findings.map((finding) => finding.ruleCode)).toEqual(
      expect.arrayContaining(["CR002", "CR003"]),
    );
    expect(result.notices.map((notice) => notice.group)).toContain("cCredPres");
    expect(JSON.stringify([result.findings, result.notices])).not.toContain("ZZZ");

    const cr002 = result.findings.find((finding) => finding.ruleCode === "CR002");
    expect(cr002?.message).toBe(
      "Item 1: CST fora do formato oficial (3 dígitos) não existe na tabela oficial de IBS/CBS.",
    );
    expect(cr002?.found).toBe("fora do formato oficial (3 dígitos)");
  });

  it("não repete o CST fora do formato ao apontar cClassTrib incompatível", () => {
    const result = auditNfeXml(buildNfe({ cst: HUGE, cClassTrib: "000001" }));
    const cr003 = result.findings.find((finding) => finding.ruleCode === "CR003");
    expect(cr003?.found).toBe("CST fora do formato oficial (3 dígitos)");
    expect(JSON.stringify(result.findings)).not.toContain("ZZZ");
  });

  it("continua mostrando o código com formato válido que não existe na tabela", () => {
    const result = auditNfeXml(buildNfe({ cst: "999", cClassTrib: "999999" }));
    expect(result.findings.map((finding) => finding.found)).toEqual(["999", "999999"]);
    expect(result.findings[0]?.message).toContain('CST "999" não existe');
  });

  it("só aceita chave, número, série e CNPJ/CPF no formato do esquema oficial", () => {
    expect(readMeta({ id: `NFe${VALID_KEY}` }).accessKey).toBe(VALID_KEY);
    // O esquema PL_010i já prevê CNPJ alfanumérico.
    expect(readMeta({ id: `NFe${ALPHANUMERIC_KEY}` }).accessKey).toBe(ALPHANUMERIC_KEY);
    expect(readMeta({ id: `NFe${HUGE}` }).accessKey).toBeNull();
    expect(readMeta({ id: VALID_KEY }).accessKey).toBeNull();

    expect(readMeta({ ide: "<serie>0</serie><nNF>123456789</nNF>" })).toMatchObject({
      series: "0",
      number: "123456789",
    });
    expect(readMeta({ ide: `<serie>${HUGE}</serie><nNF>${HUGE}</nNF>` })).toMatchObject({
      series: null,
      number: null,
    });
    expect(readMeta({ emit: "<CNPJ>12ABC34501DE35</CNPJ>" }).issuer?.taxId).toBe("12ABC34501DE35");
    expect(readMeta({ emit: `<CNPJ>${HUGE}</CNPJ>` }).issuer).toMatchObject({
      taxId: null,
      taxIdType: null,
    });
    expect(readMeta({ emit: `<CPF>${HUGE}</CPF>` }).issuer?.taxId).toBeNull();
  });

  it("limita o nome do emitente aos 60 caracteres do esquema oficial", () => {
    expect(readMeta({ emit: "<xNome>EMPRESA SINTETICA</xNome>" }).issuer?.name).toBe(
      "EMPRESA SINTETICA",
    );
    expect(readMeta({ emit: `<xNome>${"N".repeat(60)}</xNome>` }).issuer?.name).toBe("N".repeat(60));
    expect(readMeta({ emit: `<xNome>${HUGE}</xNome>` }).issuer?.name).toBe(`${"Z".repeat(60)}…`);
  });

  it("mantém pequeno o relatório de uma nota com todos os campos gigantes", () => {
    const xml = buildNfe({ cst: HUGE, cClassTrib: HUGE, ide: `<nNF>${HUGE}</nNF>` })
      .replace("<infNFe ", `<infNFe Id="${HUGE}" `)
      .replace("</emit>", `<CNPJ>${HUGE}</CNPJ><xNome>${HUGE}</xNome></emit>`);
    const report = buildBatchReport([
      createInvoiceReportFromAudit("n.xml", "n.xml", auditNfeXml(xml)),
    ]);
    expect(formatReportAsJson(report).length).toBeLessThan(20_000);
    expect(formatReportAsCsv(report).length).toBeLessThan(20_000);
  });
});
