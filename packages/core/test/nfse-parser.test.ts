import { describe, expect, it } from "vitest";
import { CoreError, XmlSecurityError, parseNfseXml } from "../src/index.js";
import type { NfseOptions } from "./nfse-builder.js";
import { REDUCED_60, buildNfse } from "./nfse-builder.js";

function errorCode(xml: string): string | null {
  try {
    parseNfseXml(xml);
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(CoreError);
    return (error as CoreError).code;
  }
}

describe("NBS da NFS-e", () => {
  it.each(["1.01", "1.02"] as const)("lê cNBS no leiaute %s", (layout) => {
    expect(parseNfseXml(buildNfse({ layout, nbs: "123011100" })).nbsCode).toBe("123011100");
  });

  it.each([
    ["ausente", undefined],
    ["vazia", ""],
    ["com pontos", "1.2301.11.00"],
    ["com menos dígitos", "12301110"],
    ["com mais dígitos", "1230111000"],
    ["com texto hostil", "&lt;img src=x&gt;"],
  ])("NBS %s não é lida", (_name, nbs) => {
    const options: NfseOptions = nbs === undefined ? {} : { nbs };
    expect(parseNfseXml(buildNfse(options)).nbsCode).toBeNull();
  });

  it("recusa a tag repetida", () => {
    const xml = buildNfse({ nbs: "123011100" });
    const tag = "<cNBS>123011100</cNBS>";
    expect(errorCode(xml.replace(tag, tag + tag))).toBe("XML_DUPLICATE_TAG");
  });
});

describe("leitura da NFS-e nacional", () => {
  it.each(["1.01", "1.02"] as const)("lê os mesmos dados no leiaute %s", (layout) => {
    const nfse = parseNfseXml(buildNfse({ layout, ...REDUCED_60 }));
    expect(nfse.layout).toBe(layout);
    expect(nfse.document).toEqual({
      documentType: "NFS-e",
      model: "",
      accessKey: "51034031200000000000191000000000000126120000123456",
      number: "1",
      series: "1",
      issuedAt: "2026-12-15",
      competenceDate: "2026-12-15",
      environmentType: "1",
      issuer: {
        taxId: "00000000000191",
        taxIdType: "CNPJ",
        name: "PRESTADOR SINTETICO MODELO LTDA",
      },
      govPurchase: null,
    });
    expect(nfse).toMatchObject({
      emissionType: "1",
      statusCode: "100",
      issuerRole: "1",
      simplesOption: "1",
      purpose: "0",
      serviceCode: "170101",
      hasIntermediary: false,
      isGovPurchase: false,
    });
    expect(nfse.content?.declaration).toEqual({
      cst: "200",
      cClassTrib: "200028",
      hasDeferral: false,
      hasRegularTaxation: false,
      hasFreeTradeZoneFlag: false,
    });
    expect(nfse.content?.taxes).toEqual({
      baseCents: 85_750,
      ibsUf: {
        nominalRateScale4: 1_000,
        reductionRateScale4: 600_000,
        effectiveRateScale4: 400,
        deferralCents: 0,
        valueCents: 34,
      },
      ibsMun: {
        nominalRateScale4: 0,
        reductionRateScale4: 600_000,
        effectiveRateScale4: 0,
        deferralCents: 0,
        valueCents: 0,
      },
      cbs: {
        nominalRateScale4: 9_000,
        reductionRateScale4: 600_000,
        effectiveRateScale4: 3_600,
        deferralCents: 0,
        valueCents: 309,
      },
      ibsTotalCents: 34,
    });
    expect(nfse.content?.amounts).toEqual({
      serviceCents: 100_000,
      unconditionalDiscountCents: 0,
      issCents: 5_000,
      issTaxationType: "1",
      pisCofins: {
        cst: "01",
        pisCents: 1_650,
        cofinsCents: 7_600,
        retentionType: "0",
      },
      hasBaseAdjustment: false,
      netCents: 100_000,
    });
    expect(nfse.content?.totalCents).toBe(100_000);
    expect(nfse.content?.unrecognizedTags).toEqual([]);
  });

  it.each<[string, NfseOptions]>([
    [
      "dedução do leiaute 1.01",
      {
        layout: "1.01",
        extra: { adjustment: "<vDedRed><vDR>1.00</vDR></vDedRed>" },
      },
    ],
    [
      "ajuste do leiaute 1.02",
      {
        extra: {
          adjustment: "<vAjusteBC><vAjusteBCISSQN>1.00</vAjusteBCISSQN></vAjusteBC>",
        },
      },
    ],
    ["reembolso declarado", { layout: "1.01", extra: { declaredValues: "<gReeRepRes/>" } }],
    [
      "reembolso calculado",
      {
        layout: "1.01",
        extra: { calculatedValues: "<vCalcReeRepRes>1.00</vCalcReeRepRes>" },
      },
    ],
    [
      "ajuste calculado",
      {
        extra: {
          calculatedValues: "<vCalcAjusteBCIBSCBS>1.00</vCalcAjusteBCIBSCBS>",
        },
      },
    ],
  ])("reconhece ajuste da base: %s", (_label, options) => {
    expect(parseNfseXml(buildNfse(options)).content?.amounts.hasBaseAdjustment).toBe(true);
  });

  it("não trata ajuste calculado zerado como ajuste", () => {
    const xml = buildNfse({
      extra: {
        calculatedValues: "<vCalcAjusteBCIBSCBS>0.00</vCalcAjusteBCIBSCBS>",
      },
    });
    expect(parseNfseXml(xml).content?.amounts.hasBaseAdjustment).toBe(false);
  });

  it("aceita o grupo calculado sem valores, como o leiaute 1.02 admite", () => {
    const content = parseNfseXml(buildNfse({ withTaxes: false })).content;
    expect(content?.hasCalculatedGroup).toBe(true);
    expect(content?.taxes).toBeNull();
    expect(content?.hasIncompleteTaxes).toBe(false);
  });

  it("distingue valores incompletos de valores ausentes", () => {
    const xml = buildNfse().replace(/<gCBS>.*?<\/gCBS>/, "");
    expect(parseNfseXml(xml).content).toMatchObject({
      taxes: null,
      hasIncompleteTaxes: true,
    });
  });

  it.each<[string, NfseOptions]>([
    ["declarado", { extra: { declaredGroup: "<cCredPres>01</cCredPres>" } }],
    ["ausente", {}],
  ])("lê o crédito presumido %s", (label, options) => {
    expect(parseNfseXml(buildNfse(options)).content?.hasPresumedCredit).toBe(label === "declarado");
  });

  it.each(["1.00", "1.03", "2.00", null])("não lê os tributos na versão %s", (version) => {
    const nfse = parseNfseXml(buildNfse({ version }));
    expect(nfse.layout).toBeNull();
    expect(nfse.content).toBeNull();
    expect(nfse.document.accessKey).not.toBeNull();
  });

  it("lista as tags fora do esquema, com o caminho", () => {
    const xml = buildNfse({
      extra: {
        declared: "<indZFMALC>1</indZFMALC>",
        totals: "<gNovo><x/></gNovo>",
      },
    });
    const content = parseNfseXml(xml).content;
    expect(content?.unrecognizedTags).toEqual([
      "infNFSe/IBSCBS/totCIBS/gNovo",
      "infNFSe/DPS/infDPS/IBSCBS/indZFMALC",
    ]);
    expect(content?.declaration?.hasFreeTradeZoneFlag).toBe(true);
  });
});

describe("NFS-e como entrada hostil", () => {
  it("recusa DTD e entidade externa", () => {
    const xml = `<!DOCTYPE NFSe [<!ENTITY x SYSTEM "file:///etc/passwd">]>${buildNfse()}`;
    expect(() => parseNfseXml(xml)).toThrow(XmlSecurityError);
  });

  it.each([
    ["grupo calculado", (xml: string) => xml.replace("<totCIBS>", "<totCIBS/><totCIBS>")],
    [
      "competência",
      (xml: string) => xml.replace("<dCompet>", "<dCompet>2026-01-01</dCompet><dCompet>"),
    ],
    [
      "CST nos dois lugares dos leiautes",
      (xml: string) =>
        xml.replace("</cClassTrib>", "</cClassTrib><gIBSCBS><CST>200</CST></gIBSCBS>"),
    ],
    ["emitente", (xml: string) => xml.replace("</CNPJ>", "</CNPJ><CPF>00000000191</CPF>")],
  ])("recusa tag duplicada: %s", (_label, change) => {
    expect(errorCode(change(buildNfse()))).toBe("XML_DUPLICATE_TAG");
  });

  it.each(["-1.00", "1,00", "1e3", "NaN", "99999999999999999.00"])(
    "recusa o valor malformado %s",
    (base) => {
      expect(errorCode(buildNfse({ base }))).toBe("XML_INVALID_NUMBER");
    },
  );

  it("recusa a nota sem campo obrigatório do cálculo", () => {
    expect(errorCode(buildNfse().replace(/<vLiq>.*?<\/vLiq>/, ""))).toBe(
      "XML_MISSING_REQUIRED_TAG",
    );
  });

  it.each(["<NFe/>", "<NFSe/>", "<CompNfse><Nfse><InfNfse/></Nfse></CompNfse>"])(
    "recusa outro documento: %s",
    (xml) => {
      expect(errorCode(xml)).toBe("XML_NOT_NFSE");
    },
  );

  it("não repete identificação fora do formato oficial", () => {
    const xml = buildNfse({ issuerName: "A".repeat(5_000) })
      .replace(/Id="NFS[^"]*"/, 'Id="NFSlixo"')
      .replace("<nNFSe>1<", "<nNFSe>=1+1<")
      .replace("<serie>1<", "<serie>&lt;b&gt;<")
      .replace("<dCompet>2026-12-15<", "<dCompet>2026-02-30<");
    const { document } = parseNfseXml(xml);
    expect(document).toMatchObject({
      accessKey: null,
      number: null,
      series: null,
      competenceDate: null,
    });
    expect(document.issuer?.name).toHaveLength(301);
  });
});
