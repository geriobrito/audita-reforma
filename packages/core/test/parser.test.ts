import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { XmlParseError, XmlSecurityError, parseNfeXml, parseXmlStrict } from "../src/index.js";
import { buildGTribSn, buildNfe, buildSimplesTotal } from "./nfe-builder.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURES_DIR = path.resolve(__dirname, "../../../fixtures");

function loadFixture(filename: string): string {
  return fs.readFileSync(path.join(FIXTURES_DIR, filename), "utf8");
}

describe("@audita-reforma/core — parser XML seguro de NF-e (modelo 55)", () => {
  it("extrai cabeçalho, itens (IBSCBS/gRed) e totais de NF-e autorizada com Signature e protNFe", () => {
    const xml = loadFixture("nfe-valida.xml");
    const parsed = parseNfeXml(xml);

    expect(parsed.document.model).toBe("55");
    expect(parsed.document.accessKey).toBe("51261200000000000191550010000000011000000011");
    expect(parsed.document.issuedAt).toBe("2026-12-15");
    expect(parsed.document.issuer).toEqual({
      taxId: "00000000000191",
      taxIdType: "CNPJ",
      name: "EMPRESA SINTETICA MODELO LTDA",
      taxRegimeCode: null,
      ibsCbsRegimeType: null,
    });
    expect(parsed.items).toHaveLength(2);

    expect(parsed.items[0]?.ibsCbs?.cst).toBe("000");
    expect(parsed.items[0]?.ibsCbs?.cClassTrib).toBe("000001");
    expect(parsed.items[0]?.ibsCbs?.details?.baseCents).toBe(10_000);
    expect(parsed.items[0]?.ibsCbs?.details?.cbs.valueCents).toBe(90);

    expect(parsed.items[1]?.ibsCbs?.cst).toBe("200");
    expect(parsed.items[1]?.ibsCbs?.cClassTrib).toBe("200030");
    expect(parsed.items[1]?.ibsCbs?.details?.cbs.reduction?.reductionRateScale4).toBe(600_000);
    expect(parsed.items[1]?.ibsCbs?.details?.cbs.reduction?.effectiveRateScale4).toBe(3_600);

    expect(parsed.totals?.baseCents).toBe(30_000);
    expect(parsed.totals?.ibs?.totalCents).toBe(18);
    expect(parsed.totals?.cbs?.totalCents).toBe(162);
  });

  it("aceita UTF-8 BOM, declaração XML, comentários, CDATA, processing instructions e prefixos de namespace", () => {
    const xml =
      "\uFEFF<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
      "<?custom-pi versao=\"1\"?>\n" +
      "<!-- comentário no prólogo -->\n" +
      '<nfe:NFe xmlns:nfe="http://www.portalfiscal.inf.br/nfe">' +
      '<nfe:infNFe Id="NFe51270100000000000191550010000000991000000099" versao="4.00">' +
      "<nfe:ide><nfe:mod>55</nfe:mod><nfe:dhEmi>2027-02-01T08:00:00-04:00</nfe:dhEmi></nfe:ide>" +
      '<nfe:det nItem="1">' +
      "<nfe:prod><nfe:xProd><![CDATA[Produto <especial> & teste]]></nfe:xProd></nfe:prod>" +
      "<nfe:imposto><!-- comentário interno --><nfe:IBSCBS><nfe:CST>410</nfe:CST><nfe:cClassTrib>410002</nfe:cClassTrib></nfe:IBSCBS></nfe:imposto>" +
      "</nfe:det>" +
      "<nfe:total/>" +
      "</nfe:infNFe>" +
      "</nfe:NFe><!-- comentário no epílogo -->";

    const parsed = parseNfeXml(xml);
    expect(parsed.items[0]?.description).toBe("Produto <especial> & teste");
    expect(parsed.items[0]?.ibsCbs?.cst).toBe("410");
  });

  it("mede maxXmlBytes em bytes UTF-8 e não em caracteres UTF-16", () => {
    // 10 caracteres acentuados 'á' = 20 bytes em UTF-8, mas length = 10
    const xml = `<a b="áááááááááá"/>`; // 19 chars, 29 bytes UTF-8
    expect(xml.length).toBe(19);
    expect(() => parseXmlStrict(xml, { maxXmlBytes: 25 })).toThrow(XmlSecurityError);
    expect(() => parseXmlStrict(xml, { maxXmlBytes: 30 })).not.toThrow();
  });

  it("rejeita modelo diferente de 55 e tags relevantes duplicadas", () => {
    const nfce = loadFixture("nfe-nao-tributada-valida.xml").replace("<mod>55</mod>", "<mod>65</mod>");
    expect(() => parseNfeXml(nfce)).toThrow(XmlParseError);

    const dupCst = loadFixture("nfe-nao-tributada-valida.xml").replace(
      "<CST>410</CST>",
      "<CST>410</CST><CST>000</CST>",
    );
    try {
      parseNfeXml(dupCst);
      expect.unreachable("deveria rejeitar CST duplicado");
    } catch (err) {
      expect(err).toBeInstanceOf(XmlParseError);
      expect((err as XmlParseError).code).toBe("XML_DUPLICATE_TAG");
    }

    const dupIbsCbs = loadFixture("nfe-nao-tributada-valida.xml").replace(
      "</IBSCBS>",
      "</IBSCBS><IBSCBS><CST>410</CST><cClassTrib>410002</cClassTrib></IBSCBS>",
    );
    expect(() => parseNfeXml(dupIbsCbs)).toThrow(/duplicada/i);
  });

  describe("campos de finalidade, regime e produto usados pela CR001", () => {
    const FIELD_XML = `<NFe xmlns="http://www.portalfiscal.inf.br/nfe">
  <infNFe versao="4.00">
    <ide><mod>55</mod><finNFe>5</finNFe><tpNFDebito>07</tpNFDebito><tpNFCredito>03</tpNFCredito></ide>
    <emit><CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS></emit>
    <det nItem="1">
      <prod><CFOP>5656</CFOP><comb><cProdANP>000000000</cProdANP></comb></prod>
      <imposto/>
    </det>
  </infNFe>
</NFe>`;

    it("lê os sete campos e devolve null quando ausentes", () => {
      const parsed = parseNfeXml(FIELD_XML);
      expect(parsed.document).toMatchObject({
        issuePurpose: "5",
        debitNoteType: "07",
        creditNoteType: "03",
        issuer: { taxRegimeCode: "1", ibsCbsRegimeType: "1" },
      });
      expect(parsed.items[0]).toMatchObject({ cfop: "5656", anpProductCode: "000000000" });

      const empty = parseNfeXml(
        '<NFe><infNFe><ide><mod>55</mod></ide><emit/><det nItem="1"><imposto/></det></infNFe></NFe>',
      );
      expect(empty.document).toMatchObject({
        issuePurpose: null,
        debitNoteType: null,
        creditNoteType: null,
        issuer: { taxRegimeCode: null, ibsCbsRegimeType: null },
      });
      expect(empty.items[0]).toMatchObject({ cfop: null, anpProductCode: null });
    });

    it.each([
      "finNFe",
      "tpNFDebito",
      "tpNFCredito",
      "CRT",
      "tpRegimeIBSCBS",
      "CFOP",
      "comb",
      "cProdANP",
    ])("rejeita <%s> duplicada", (tag) => {
      const duplicated = FIELD_XML.replace(new RegExp(`<${tag}>.*</${tag}>`), "$&$&");
      expect(duplicated).not.toBe(FIELD_XML);
      expect(() => parseNfeXml(duplicated)).toThrow(
        expect.objectContaining({ code: "XML_DUPLICATE_TAG" }),
      );
    });
  });

  describe("campos do Simples Nacional (NT 2026.005 v1.01)", () => {
    const SIMPLES_XML = buildNfe({
      cst: "000",
      cClassTrib: "000001",
      ide: "<dhSaiEnt>2027-03-02T08:00:00-03:00</dhSaiEnt><dPrevEntrega>2027-03-05</dPrevEntrega><finNFe>1</finNFe>",
      prod: "<cAtivSN>01</cAtivSN>",
      inner: buildGTribSn({ ibsRate: "0.0068", ibsValue: "0.07", cbsRate: "0.6132", cbsValue: "6.13" }),
      total: `<IBSCBSTot>${buildSimplesTotal("0.07", "6.13")}</IBSCBSTot>`,
    });

    it("lê gTribSN do item e do total em inteiros, cAtivSN e as datas da operação", () => {
      const { document, items, totals } = parseNfeXml(SIMPLES_XML);
      expect(items[0]?.simplesActivityCode).toBe("01");
      expect(items[0]?.ibsCbs?.simplesTaxes).toEqual({
        ibs: { rateScale4: 68, valueCents: 7 },
        cbs: { rateScale4: 6132, valueCents: 613 },
      });
      expect(totals?.simplesTaxes).toEqual({ ibsCents: 7, cbsCents: 613 });
      expect(document).toMatchObject({ movedAt: "2027-03-02", expectedDeliveryAt: "2027-03-05" });
    });

    it("aceita gTribSN sem gIBSSN, opcional no esquema", () => {
      const xml = SIMPLES_XML.replace(/<gIBSSN>.*<\/gIBSSN>/, "");
      expect(parseNfeXml(xml).items[0]?.ibsCbs?.simplesTaxes?.ibs).toBeNull();
    });

    it("devolve null quando os campos não existem", () => {
      const { document, items, totals } = parseNfeXml(loadFixture("nfe-valida.xml"));
      expect(items[0]?.simplesActivityCode).toBeNull();
      expect(items[0]?.ibsCbs?.simplesTaxes).toBeNull();
      expect(totals?.simplesTaxes).toBeNull();
      expect(document).toMatchObject({ movedAt: null, expectedDeliveryAt: null });
    });

    it.each(["gCBSSN", "pCBSSN", "vCBSSN", "pIBSSN", "vIBSSN"])(
      "rejeita gTribSN sem <%s>, obrigatória no esquema",
      (tag) => {
        const xml = SIMPLES_XML.replace(new RegExp(`<${tag}>.*?</${tag}>`), "");
        expect(() => parseNfeXml(xml)).toThrow(XmlParseError);
      },
    );

    it.each(["gTribSN", "gIBSSN", "gCBSSN", "vCBSSN", "cAtivSN", "dhSaiEnt", "dPrevEntrega"])(
      "rejeita <%s> duplicada",
      (tag) => {
        const xml = SIMPLES_XML.replace(new RegExp(`<${tag}>.*?</${tag}>`), "$&$&");
        expect(() => parseNfeXml(xml)).toThrow(
          expect.objectContaining({ code: "XML_DUPLICATE_TAG" }),
        );
      },
    );

    it.each(["-6.13", "6,13", "NaN", "9".repeat(40)])("rejeita o valor %s", (value) => {
      const xml = SIMPLES_XML.replace("<vCBSSN>6.13</vCBSSN></gCBSSN>", `<vCBSSN>${value}</vCBSSN></gCBSSN>`);
      expect(() => parseNfeXml(xml)).toThrow();
    });
  });

  it("extrai emitente com CPF, tolera ausência de <emit> e rejeita CNPJ+CPF simultâneos", () => {
    const semEmit = loadFixture("nfe-nao-tributada-valida.xml").replace(
      /<emit>[\s\S]*?<\/emit>/,
      "",
    );
    expect(parseNfeXml(semEmit).document.issuer).toBeNull();

    const comCpf = loadFixture("nfe-nao-tributada-valida.xml").replace(
      "<CNPJ>00000000000191</CNPJ>",
      "<CPF>00000000191</CPF>",
    );
    expect(parseNfeXml(comCpf).document.issuer).toEqual({
      taxId: "00000000191",
      taxIdType: "CPF",
      name: "EMPRESA SINTETICA MODELO LTDA",
      taxRegimeCode: "3",
      ibsCbsRegimeType: null,
    });

    const ambos = loadFixture("nfe-nao-tributada-valida.xml").replace(
      "<CNPJ>00000000000191</CNPJ>",
      "<CNPJ>00000000000191</CNPJ><CPF>00000000191</CPF>",
    );
    try {
      parseNfeXml(ambos);
      expect.unreachable("deveria rejeitar CNPJ e CPF simultâneos");
    } catch (err) {
      expect(err).toBeInstanceOf(XmlParseError);
      expect((err as XmlParseError).code).toBe("XML_DUPLICATE_TAG");
    }
  });
});
