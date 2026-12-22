import { describe, expect, it } from "vitest";
import { auditNfeXml, sumItemTaxDifferences } from "../src/index.js";
import type { AuditResult } from "../src/index.js";
import { buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import type { GIbsCbsOptions } from "./nfe-builder.js";

const VIBS = "IBSCBS.gIBSCBS.vIBS";

function audit(gIbsCbs: GIbsCbsOptions, afterGroup = ""): AuditResult {
  return auditNfeXml(
    buildNfe({ cst: "000", cClassTrib: "000001", inner: `${buildGIbsCbs(gIbsCbs)}${afterGroup}` }),
  );
}

function credPresOper(code: string, ibsCredit?: string): string {
  const ibs = ibsCredit
    ? `<gIBSCredPres><pCredPres>0.0100</pCredPres><vCredPres>${ibsCredit}</vCredPres></gIBSCredPres>`
    : "";
  return `<gCredPresOper><vBCCredPres>1000.00</vBCCredPres><cCredPres>${code}</cCredPres>${ibs}</gCredPresOper>`;
}

const ibsDifferences = (result: AuditResult) =>
  result.findings
    .filter((finding) => finding.ruleCode === "CR005")
    .map((finding) => [finding.field.replace("IBSCBS.gIBSCBS.", ""), finding.differenceCents]);

describe("CR005 — vIBS conferido contra as parcelas declaradas (rejeição 1150)", () => {
  it("aceita vIBS igual à soma de vIBSUF e vIBSMun", () => {
    expect(ibsDifferences(audit({}))).toEqual([]);
  });

  it("aponta diferença de 1 centavo, porque a NT não prevê tolerância", () => {
    const result = audit({ ibsValue: "1.01" });
    expect(ibsDifferences(result)).toEqual([["vIBS", 1]]);
    const finding = result.findings.find((item) => item.field === VIBS);
    expect(finding?.message).toContain("rejeição 1150 (NT 2025.002 v1.61, regra UB54a-10)");
    expect(finding?.message).not.toContain("tolerância");
  });

  it("não repete em vIBS o erro de vIBSUF quando a soma declarada fecha", () => {
    const result = audit({ ibsUfValue: "6.00" });
    expect(ibsDifferences(result)).toEqual([["gIBSUF.vIBSUF", 500]]);
    expect(sumItemTaxDifferences(result.findings).ibsDifferenceCents).toBe(500n);
  });

  it("aponta as duas diferenças quando vIBSUF está errado e vIBS não o acompanha", () => {
    const result = audit({ ibsUfValue: "6.00", ibsValue: "1.00" });
    expect(ibsDifferences(result)).toEqual([
      ["gIBSUF.vIBSUF", 500],
      ["vIBS", -500],
    ]);
    // O vIBS final está certo: a soma líquida é zero, e a absoluta mostra que há erro.
    expect(sumItemTaxDifferences(result.findings)).toEqual({
      ibsDifferenceCents: 0n,
      cbsDifferenceCents: 0n,
      ibsAbsoluteDifferenceCents: 1000n,
      cbsAbsoluteDifferenceCents: 0n,
    });
  });

  it("não tolera nem um erro de arredondamento entre as parcelas aceitas e vIBS", () => {
    // vIBSUF de 1,01 está na tolerância de 1 centavo; vIBS tem de somar o valor declarado.
    expect(ibsDifferences(audit({ ibsUfValue: "1.01", ibsValue: "1.00" }))).toEqual([["vIBS", -1]]);
  });
});

describe("CR005 — vIBS com crédito presumido", () => {
  it("deduz vCredPres quando a tabela oficial manda deduzir (código 04)", () => {
    expect(ibsDifferences(audit({ ibsValue: "0.90" }, credPresOper("04", "0.10")))).toEqual([]);
    expect(ibsDifferences(audit({ ibsValue: "1.00" }, credPresOper("04", "0.10")))).toEqual([
      ["vIBS", 10],
    ]);
  });

  it("não deduz quando a tabela oficial não manda deduzir (código 01)", () => {
    expect(ibsDifferences(audit({ ibsValue: "0.90" }, credPresOper("01", "0.10")))).toEqual([
      ["vIBS", -10],
    ]);
  });

  it("com código desconhecido, mantém o aviso e não perde a diferença das parcelas", () => {
    const result = audit({ ibsUfValue: "6.00" }, credPresOper("99"));
    expect(result.notices.map((notice) => notice.group)).toContain("cCredPres");
    expect(ibsDifferences(result)).toEqual([["gIBSUF.vIBSUF", 500]]);
    expect(sumItemTaxDifferences(result.findings).ibsDifferenceCents).toBe(500n);
  });

  it("com código desconhecido, aceita vIBS com ou sem a dedução, e só aponta o que não fecha", () => {
    expect(ibsDifferences(audit({ ibsValue: "1.00" }, credPresOper("99", "0.10")))).toEqual([]);
    expect(ibsDifferences(audit({ ibsValue: "0.90" }, credPresOper("99", "0.10")))).toEqual([]);
    // Não fecha de nenhum jeito: vale a menor diferença, a mais favorável ao emitente.
    expect(ibsDifferences(audit({ ibsValue: "3.00" }, credPresOper("99", "0.10")))).toEqual([
      ["vIBS", 200],
    ]);
  });
});

describe("soma das diferenças de IBS e CBS dos itens", () => {
  it("soma líquida e soma absoluta, sem misturar diferimento nem totalizadores", () => {
    const both = [
      ...audit({ ibsUfValue: "1.90", cbsValue: "8.00" }).findings,
      ...audit({ ibsUfValue: "0.10", cbsValue: "12.00" }).findings,
    ];
    expect(sumItemTaxDifferences(both)).toEqual({
      ibsDifferenceCents: 0n,
      cbsDifferenceCents: 200n,
      ibsAbsoluteDifferenceCents: 180n,
      cbsAbsoluteDifferenceCents: 400n,
    });
  });
});
