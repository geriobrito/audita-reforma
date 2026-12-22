import { describe, expect, it } from "vitest";
import { auditNfeXml } from "../src/index.js";
import { auditItem, dev, dif, loadFixture, red } from "./support/tax-adjustment-xml.js";
import type { ItemXml } from "./support/tax-adjustment-xml.js";

function summarize(fixture: string): readonly string[] {
  return auditNfeXml(loadFixture(fixture)).findings.map(
    (f) => `${f.ruleCode} ${f.field.replace("IBSCBS.gIBSCBS.", "")}: ${f.expected} x ${f.found}`,
  );
}

/** CST 515 / 515001 válido: redução de 60% e diferimento de 50%. */
const PARTIAL_DEFERRAL: ItemXml = {
  cst: "515",
  cClassTrib: "515001",
  uf: { rate: "0.1000", groups: dif("50.0000", "0.20") + red("60.0000", "0.0400"), value: "0.20" },
  mun: { rate: "0.0000", groups: dif("50.0000", "0.00") + red("60.0000", "0.0000"), value: "0.00" },
  ibs: "0.20",
  cbs: { rate: "0.9000", groups: dif("50.0000", "1.80") + red("60.0000", "0.3600"), value: "1.80" },
};

describe("CR004/CR005 — diferimento: cenários da issue #32", () => {
  it("aponta gDif em CST 000 e o valor de CBS zerado por ele", () => {
    expect(summarize("nfe-diferimento-indevido.xml")).toEqual([
      "CR004 gCBS.gDif: Grupo <gDif> não informado x informado",
      "CR004 gCBS.vCBS: R$ 9,00 x R$ 0,00",
    ]);
  });

  it("aponta falta de gDif em CST 510, sem estimar o valor do imposto", () => {
    expect(summarize("nfe-diferimento-ausente.xml")).toEqual([
      "CR004 gCBS.gDif: Grupo <gDif> preenchido x ausente",
      "CR005 gIBSUF.gDif: Grupo <gDif> preenchido x ausente",
      "CR005 gIBSMun.gDif: Grupo <gDif> preenchido x ausente",
    ]);
  });

  it("aceita CST 515 com redução e diferimento corretos", () => {
    const result = auditNfeXml(loadFixture("nfe-diferimento-valida.xml"));
    expect(result.findings).toEqual([]);
    expect(result.notices).toEqual([]);
  });

  it("cita a rejeição da NT e a tabela de CST", () => {
    const [finding] = auditNfeXml(loadFixture("nfe-diferimento-ausente.xml")).findings;
    expect(finding?.message).toContain("rejeição 1061");
    expect(finding?.message).toContain("UB59-10");
    expect(finding?.message).toContain("grupo gDif da CBS ausente");
    expect(finding?.legalBasis.officialTable?.sourceId).toBe("nfe-it-2025-002-v1.71-cst");
  });
});

describe("CR004/CR005 — recálculo de vDif", () => {
  it("usa a alíquota efetiva quando há gRed", () => {
    expect(auditItem(PARTIAL_DEFERRAL).fields).toEqual([]);
  });

  it("tolera 1 centavo e aponta 2 centavos", () => {
    const withCbsDeferral = (vDif: string, vCbs: string) =>
      auditItem({
        ...PARTIAL_DEFERRAL,
        cbs: {
          rate: "0.9000",
          groups: dif("50.0000", vDif) + red("60.0000", "0.3600"),
          value: vCbs,
        },
      });
    expect(withCbsDeferral("1.81", "1.79").fields).toEqual([]);
    const result = withCbsDeferral("1.82", "1.78");
    expect(result.fields).toEqual(["gCBS.gDif.vDif", "gCBS.vCBS"]);
    expect(result.findings[0]).toMatchObject({
      expectedCents: 180,
      foundCents: 182,
      differenceCents: 2,
    });
    expect(result.findings[0]?.message).toContain("1062");
  });

  it("aponta vDif do IBS UF e do IBS Municipal com as rejeições próprias", () => {
    const result = auditItem({
      cst: "510",
      cClassTrib: "510001",
      uf: { rate: "0.0500", groups: dif("100.0000", "0.10"), value: "0.00" },
      mun: { rate: "0.0500", groups: dif("100.0000", "0.10"), value: "0.00" },
      ibs: "0.00",
      cbs: { rate: "0.9000", groups: dif("100.0000", "9.00"), value: "0.00" },
    });
    const deferralFindings = result.findings.filter((f) => f.field.endsWith("vDif"));
    expect(deferralFindings.map((f) => f.message.match(/rejeição (\d+)/)?.[1])).toEqual([
      "1031",
      "1045",
    ]);
  });

  it("não aponta vDif coerente com pAliqEfet quando o erro está em pRedAliq", () => {
    const result = auditItem({
      ...PARTIAL_DEFERRAL,
      cbs: {
        rate: "0.9000",
        groups: dif("50.0000", "2.25") + red("50.0000", "0.4500"),
        value: "2.25",
      },
    });
    expect(result.fields).toEqual(["gCBS.gRed.pRedAliq", "gCBS.vCBS"]);
    expect(result.findings[1]).toMatchObject({ expectedCents: 180, foundCents: 225 });
  });

  it("calcula sem perda de precisão no limite do campo monetário", () => {
    const result = auditItem({
      cst: "510",
      cClassTrib: "510001",
      base: "9999999999999.99",
      uf: { rate: "0.0000", groups: dif("100.0000", "0.00"), value: "0.00" },
      mun: { rate: "0.0000", groups: dif("100.0000", "0.00"), value: "0.00" },
      ibs: "0.00",
      cbs: { rate: "33.3333", groups: dif("33.3333", "1111108888890.00"), value: "2222221111110.00" },
    });
    expect(result.fields).toEqual([]);
  });
});

describe("CR004/CR005 — devolução de tributo (gDevTrib)", () => {
  it("aponta gDevTrib nos três tributos e refaz o imposto sem a dedução", () => {
    expect(summarize("nfe-devolucao-tributo-indevida.xml")).toEqual([
      "CR004 gCBS.gDevTrib: Grupo <gDevTrib> não informado x informado",
      "CR004 gCBS.vCBS: R$ 9,00 x R$ 7,20",
      "CR005 gIBSUF.gDevTrib: Grupo <gDevTrib> não informado x informado",
      "CR005 gIBSUF.vIBSUF: R$ 1,00 x R$ 0,80",
      "CR005 gIBSMun.gDevTrib: Grupo <gDevTrib> não informado x informado",
      "CR005 vIBS: R$ 1,00 x R$ 0,80",
    ]);
  });

  const auditRefund = (issuedAt: string | null) =>
    auditItem({
      cst: "000",
      cClassTrib: "000001",
      issuedAt,
      uf: { rate: "0.1000", groups: dev("0.20"), value: "0.80" },
      ibs: "0.80",
      cbs: { rate: "0.9000", groups: dev("1.80"), value: "7.20" },
    });
  const CBS_ERROR = ["gCBS.gDevTrib", "gCBS.vCBS"];
  const IBS_ERROR = ["gIBSUF.gDevTrib", "gIBSUF.vIBSUF", "vIBS"];

  it.each<[string, string | null, readonly string[], number]>([
    ["02/08/2026: nenhuma proibição", "2026-08-02", [], 2],
    ["03/08/2026: começa a do IBS", "2026-08-03", IBS_ERROR, 1],
    ["08/12/2026: véspera da CBS", "2026-12-08", IBS_ERROR, 1],
    ["09/12/2026: começa a da CBS", "2026-12-09", [...CBS_ERROR, ...IBS_ERROR], 0],
    ["sem dhEmi", null, [], 2],
    ["data impossível", "2027-02-30", [], 2],
  ])("%s", (_label, issuedAt, fields, noticeCount) => {
    const result = auditRefund(issuedAt);
    expect(result.fields).toEqual(fields);
    // Sem data válida, a nota recebe também o aviso geral de dhEmi.
    const itemNotices = result.notices.filter((notice) => notice.itemNumber !== null);
    expect(itemNotices.map((notice) => notice.group)).toEqual(
      Array.from({ length: noticeCount }, () => "gDevTrib"),
    );
  });
});
