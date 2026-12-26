import { getAllClassTribs } from "@audita-reforma/dados";
import { describe, expect, it } from "vitest";
import { auditNfeXml, auditParsedNfe, parseNfeXml } from "../src/index.js";
import type { AuditFinding } from "../src/index.js";
import { DEFAULT_TOTAL, buildGIbsCbs, buildNfe } from "./nfe-builder.js";

function buildTaxed(issuedAt: string | null, cClassTrib = "000001"): string {
  return buildNfe({
    cst: "000",
    cClassTrib,
    issuedAt,
    inner: buildGIbsCbs(),
    total: DEFAULT_TOTAL,
  });
}

describe("data de emissão (dhEmi)", () => {
  it.each([
    ["ausente", null],
    ["vazia", ""],
    ["formato brasileiro", "15/06/2026"],
    ["mês e dia impossíveis", "2027-99-99T00:00:00-03:00"],
    ["30 de fevereiro", "2026-02-30T10:00:00-03:00"],
    ["29 de fevereiro em ano comum", "2027-02-29T10:00:00-03:00"],
    ["texto colado à data", "2026-12-15abc"],
  ])("%s: um aviso no documento e issuedAt nulo", (_label, issuedAt) => {
    const result = auditNfeXml(buildTaxed(issuedAt));
    expect(result.document.issuedAt).toBeNull();
    expect(result.notices).toHaveLength(1);
    expect(result.notices[0]).toMatchObject({ itemNumber: null, group: "dhEmi" });
    expect(result.notices[0]?.message).toContain("vigência");
  });

  it.each(["2026-12-15T12:00:00-04:00", "2026-12-15T12:00:00Z", "2026-12-15"])(
    "%s é aceita, sem aviso",
    (issuedAt) => {
      const result = auditNfeXml(buildTaxed(issuedAt));
      expect(result.document.issuedAt).toBe("2026-12-15");
      expect(result.notices).toEqual([]);
    },
  );

  it("também avisa quando a data inválida chega por auditParsedNfe", () => {
    const parsed = parseNfeXml(buildTaxed("2026-12-15"));
    const result = auditParsedNfe({
      ...parsed,
      document: { ...parsed.document, issuedAt: "2027-99-99" },
    });
    expect(result.findings).toEqual([]);
    expect(result.notices.map((notice) => notice.group)).toEqual(["dhEmi"]);
  });
});

describe("CR003 — cClassTrib permitido na NF-e", () => {
  const isModelFinding = ({ rejection }: AuditFinding) => rejection?.code === "1025";

  it("aponta código que a tabela oficial não permite no modelo 55", () => {
    const [finding, ...others] = auditNfeXml(buildTaxed("2026-12-15", "000002")).findings;
    expect(others).toEqual([]);
    expect(finding).toMatchObject({ ruleCode: "CR003", field: "IBSCBS.cClassTrib", found: "000002" });
    expect(finding?.message).toContain("modelo 55");
    expect(finding?.rejection).toMatchObject({ code: "1025", rule: "UB14-25" });
  });

  it("segue o indicador da tabela oficial em todos os códigos", () => {
    for (const entry of getAllClassTribs()) {
      const { findings } = auditNfeXml(buildNfe({ cst: entry.cst, cClassTrib: entry.code }));
      expect(findings.some(isModelFinding), entry.code).toBe(!entry.documents.nfe);
    }
  });

  it.each([
    // Incluídos na versão 1.80 da tabela, com vigência desde 01/01/2026.
    "200057", "200058", "200059", "410038", "410039", "550030", "550031", "820010",
    // Só passaram a valer na NF-e na versão 1.80.
    "550024", "550025",
  ])("aceita o %s na NF-e, como na tabela do IT 2025.002 v1.80", (cClassTrib) => {
    const xml = buildNfe({ cst: cClassTrib.slice(0, 3), cClassTrib });
    const { findings } = auditNfeXml(xml);
    expect(findings.filter(({ ruleCode }) => ruleCode === "CR003")).toEqual([]);
  });

  it("código que não está na tabela continua erro de inexistente", () => {
    const { findings } = auditNfeXml(buildNfe({ cst: "410", cClassTrib: "410998" }));
    const cr003 = findings.filter(({ ruleCode }) => ruleCode === "CR003");
    expect(cr003).toHaveLength(1);
    expect(cr003[0]?.message).toContain('cClassTrib "410998" não existe na tabela oficial');
  });

  it("510002, só da DUIMP, existe na tabela e não é permitido na NF-e", () => {
    const { findings } = auditNfeXml(buildNfe({ cst: "510", cClassTrib: "510002" }));
    const cr003 = findings.filter(({ ruleCode }) => ruleCode === "CR003");
    expect(cr003).toHaveLength(1);
    expect(cr003.every(isModelFinding)).toBe(true);
  });
});
