import { describe, expect, it } from "vitest";
import { auditNfeXml } from "../src/index.js";
import { auditItem, loadFixture, red } from "./support/tax-adjustment-xml.js";

function summarize(fixture: string): readonly string[] {
  return auditNfeXml(loadFixture(fixture)).findings.map(
    (f) => `${f.ruleCode} ${f.field.replace("IBSCBS.gIBSCBS.", "")}: ${f.expected} x ${f.found}`,
  );
}

describe("CR004/CR005 — redução de alíquota: cenários da issue #32", () => {
  it("aponta pRedAliq de 100% quando o cClassTrib 200030 prevê 60%", () => {
    expect(summarize("nfe-reducao-divergente.xml")).toEqual([
      "CR004 gCBS.gRed.pRedAliq: 60,0000% x 100,0000%",
      "CR004 gCBS.vCBS: R$ 3,60 x R$ 0,00",
      "CR005 gIBSUF.gRed.pRedAliq: 60,0000% x 100,0000%",
      "CR005 gIBSUF.vIBSUF: R$ 0,40 x R$ 0,00",
      "CR005 gIBSMun.gRed.pRedAliq: 60,0000% x 100,0000%",
      "CR005 vIBS: R$ 0,40 x R$ 0,00",
    ]);
  });

  it("aponta gRed em CST 000, que não admite redução", () => {
    expect(summarize("nfe-reducao-indevida.xml")).toEqual([
      "CR004 gCBS.gRed: Grupo <gRed> não informado x informado",
      "CR004 gCBS.vCBS: R$ 9,00 x R$ 3,60",
      "CR005 gIBSUF.gRed: Grupo <gRed> não informado x informado",
      "CR005 gIBSUF.vIBSUF: R$ 1,00 x R$ 0,40",
      "CR005 gIBSMun.gRed: Grupo <gRed> não informado x informado",
      "CR005 vIBS: R$ 1,00 x R$ 0,40",
    ]);
  });

  it("aponta falta de gRed em CST 200", () => {
    expect(summarize("nfe-reducao-ausente.xml")).toEqual([
      "CR004 gCBS.gRed: Grupo <gRed> com pRedAliq de 60,0000% x ausente",
      "CR004 gCBS.vCBS: R$ 7,20 x R$ 18,00",
      "CR005 gIBSUF.gRed: Grupo <gRed> com pRedAliq de 60,0000% x ausente",
      "CR005 gIBSUF.vIBSUF: R$ 0,80 x R$ 2,00",
      "CR005 gIBSMun.gRed: Grupo <gRed> com pRedAliq de 60,0000% x ausente",
      "CR005 vIBS: R$ 0,80 x R$ 2,00",
    ]);
  });

  it("cita a rejeição da NT, a tabela oficial e o artigo do cClassTrib", () => {
    const byField = new Map(
      auditNfeXml(loadFixture("nfe-reducao-divergente.xml")).findings.map((f) => [f.field, f]),
    );
    const expected = [
      ["IBSCBS.gIBSCBS.gIBSUF.gRed.pRedAliq", "1034", "UB27-10"],
      ["IBSCBS.gIBSCBS.gIBSMun.gRed.pRedAliq", "1046", "UB46-10"],
      ["IBSCBS.gIBSCBS.gCBS.gRed.pRedAliq", "1063", "UB65-10"],
    ] as const;
    for (const [field, rejection, validation] of expected) {
      const finding = byField.get(field);
      expect(finding?.message).toContain(`rejeição ${rejection}`);
      expect(finding?.message).toContain(validation);
      expect(finding?.message).toContain(field.includes("gCBS") ? " da CBS " : " do IBS ");
      expect(finding?.legalBasis.officialTable?.sourceId).toContain("cclasstrib");
      expect(finding?.legalBasis.articles.join(" ")).toContain("Art. 131");
    }
  });
});

describe("CR004/CR005 — redução de alíquota: demais casos", () => {
  it("usa percentuais diferentes de IBS e CBS quando a tabela os distingue (200025)", () => {
    const result = auditItem({
      cst: "200",
      cClassTrib: "200025",
      uf: { rate: "0.1000", groups: red("60.0000", "0.0400"), value: "0.40" },
      mun: { rate: "0.0000", groups: red("60.0000", "0.0000"), value: "0.00" },
      ibs: "0.40",
      cbs: { rate: "0.9000", groups: red("100.0000", "0.0000"), value: "0.00" },
    });
    expect(result.fields).toEqual([]);
  });

  it("compra governamental: aceita gRed com pRedAliq zero em CST 000", () => {
    const result = auditItem({
      cst: "000",
      cClassTrib: "000001",
      govReduction: "10.0000",
      uf: { rate: "0.1000", groups: red("0.0000", "0.0900"), value: "0.90" },
      mun: { rate: "0.0000", groups: red("0.0000", "0.0000"), value: "0.00" },
      ibs: "0.90",
      cbs: { rate: "0.9000", groups: red("0.0000", "0.8100"), value: "8.10" },
    });
    expect(result.fields).toEqual([]);
  });

  it("compra governamental: aponta pRedAliq maior que zero em CST 000", () => {
    const result = auditItem({
      cst: "000",
      cClassTrib: "000001",
      govReduction: "0.0000",
      uf: { rate: "0.1000", groups: red("0.0000", "0.1000"), value: "1.00" },
      mun: { rate: "0.0000", groups: red("0.0000", "0.0000"), value: "0.00" },
      ibs: "1.00",
      cbs: { rate: "0.9000", groups: red("50.0000", "0.4500"), value: "4.50" },
    });
    expect(result.fields).toEqual(["gCBS.gRed.pRedAliq", "gCBS.vCBS"]);
    expect(result.findings[0]).toMatchObject({ expected: "0,0000%", found: "50,0000%" });
    expect(result.findings[0]?.message).toContain("1063");
  });

  it("compra governamental: aponta falta de gRed mesmo em CST 000 e com redutor zero", () => {
    const result = auditItem({
      cst: "000",
      cClassTrib: "000001",
      govReduction: "0.0000",
      uf: { rate: "0.1000", value: "1.00" },
      ibs: "1.00",
      cbs: { rate: "0.9000", value: "9.00" },
    });
    expect(result.fields).toEqual(["gCBS.gRed", "gIBSUF.gRed", "gIBSMun.gRed"]);
    expect(result.findings[0]?.message).toContain("compra governamental");
  });

  it("confere pAliqEfet contra o pRedAliq declarado, sem repetir o erro do percentual", () => {
    const result = auditItem({
      cst: "200",
      cClassTrib: "200030",
      uf: { rate: "0.1000", groups: red("60.0000", "0.0400"), value: "0.40" },
      mun: { rate: "0.0000", groups: red("60.0000", "0.0000"), value: "0.00" },
      ibs: "0.40",
      cbs: { rate: "0.9000", groups: red("50.0000", "0.4500"), value: "4.50" },
    });
    expect(result.fields).toEqual(["gCBS.gRed.pRedAliq", "gCBS.vCBS"]);
  });

  it("não compara o percentual quando CST e cClassTrib são incompatíveis (caso da CR003)", () => {
    const result = auditItem({
      cst: "200",
      cClassTrib: "000001",
      uf: { rate: "0.1000", groups: red("30.0000", "0.0700"), value: "0.70" },
      mun: { rate: "0.0000", groups: red("30.0000", "0.0000"), value: "0.00" },
      ibs: "0.70",
      cbs: { rate: "0.9000", groups: red("30.0000", "0.6300"), value: "6.30" },
    });
    expect(result.fields).toEqual([]);
  });

  it("não confere a redução com CST inexistente (caso da CR002)", () => {
    const result = auditItem({
      cst: "999",
      cClassTrib: "200030",
      uf: { rate: "0.1000", value: "1.00" },
      ibs: "1.00",
      cbs: { rate: "0.9000", value: "9.00" },
    });
    expect(result.fields).toEqual([]);
  });

  it("em ALC/ZFM, mantém a CBS fora e confere o IBS", () => {
    const result = auditItem({
      cst: "000",
      cClassTrib: "000001",
      uf: { rate: "0.1000", groups: red("60.0000", "0.0400"), value: "0.40" },
      ibs: "0.40",
      cbs: {
        rate: "0.0000",
        groups: `${red("60.0000", "0.0000")}<gALCZFMCBS><tpALCZFMCBS>1</tpALCZFMCBS></gALCZFMCBS>`,
        value: "0.00",
      },
    });
    expect(result.fields).toEqual(["gIBSUF.gRed", "gIBSUF.vIBSUF", "vIBS"]);
    expect(result.notices.map((notice) => notice.group)).toEqual(["gALCZFMCBS"]);
  });
});
