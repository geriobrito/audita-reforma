import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findCbsRate } from "@audita-reforma/dados";
import { describe, expect, it } from "vitest";
import { auditNfeXml } from "../src/index.js";
import { buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import type { NfeOptions } from "./nfe-builder.js";

const FIXTURES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../fixtures",
);

/** Uma fixture por cenário do calendário de 2027 (issue #43): achados e avisos esperados. */
const SCENARIOS: ReadonlyArray<{
  readonly fixture: string;
  readonly findings: readonly string[];
  readonly notices: readonly string[];
}> = [
  { fixture: "nfe-calendario-tributada-janeiro-2027", findings: [], notices: ["pCBS"] },
  { fixture: "nfe-calendario-importacao-janeiro-2027", findings: [], notices: ["IBSCBS"] },
  { fixture: "nfe-cr001-monofasica-sem-grupo", findings: [], notices: ["gIBSCBSMono"] },
  { fixture: "nfe-calendario-importacao-marco-2027", findings: ["CR001 IBSCBS"], notices: [] },
  {
    fixture: "nfe-calendario-monofasica-marco-2027",
    findings: ["CR001 IBSCBS.gIBSCBSMono"],
    notices: [],
  },
  { fixture: "nfe-calendario-tributada-marco-2027", findings: [], notices: [] },
  {
    fixture: "nfe-calendario-compra-governamental-marco-2027",
    findings: [],
    notices: ["gTribCompraGov"],
  },
  {
    fixture: "nfe-calendario-compra-governamental-redutor-divergente",
    findings: [],
    notices: ["gTribCompraGov", "pRedutor"],
  },
];

function auditFixture(fixture: string) {
  return auditNfeXml(fs.readFileSync(path.join(FIXTURES_DIR, `${fixture}.xml`), "utf8"));
}

function auditAt(day: string, options: Partial<NfeOptions> = {}) {
  return auditNfeXml(
    buildNfe({
      cst: "000",
      cClassTrib: "000001",
      issuedAt: `${day}T12:00:00-03:00`,
      ...options,
    }),
  );
}

const GOV_IDE =
  "<finNFe>1</finNFe><gCompraGov><tpEnteGov>1</tpEnteGov><pRedutor>25.0000</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>";

describe("calendário de 2027 com fixtures sintéticas (issue #43)", () => {
  it.each(SCENARIOS)("$fixture", ({ fixture, findings, notices }) => {
    const result = auditFixture(fixture);
    expect(result.findings.map((item) => `${item.ruleCode} ${item.field}`)).toEqual(findings);
    expect(result.notices.map((item) => item.group)).toEqual(notices);
  });
});

describe("bimestre adiado pelo acordo nas ADIs 8.053 e 8.071", () => {
  it.each([
    "nfe-calendario-tributada-janeiro-2027",
    "nfe-calendario-importacao-janeiro-2027",
    "nfe-cr001-monofasica-sem-grupo",
  ])("%s: o aviso explica o acordo e o referendo pendente", (fixture) => {
    const [notice] = auditFixture(fixture).notices;
    expect(notice?.message).toContain("ADIs 8.053 e 8.071");
    expect(notice?.message).toContain("referendo do plenário");
  });

  it.each([
    "nfe-calendario-tributada-janeiro-2027",
    "nfe-calendario-importacao-janeiro-2027",
    "nfe-cr001-monofasica-sem-grupo",
  ])("%s: cita o comunicado como orientação, e não vira divergência", (fixture) => {
    const { findings, notices, summary } = auditFixture(fixture);
    expect(notices[0]?.message).toContain("Comunicado Conjunto RFB/CGIBS de 23/12/2026");
    expect(notices[0]?.message).toContain("O comunicado orienta, mas não cria obrigação");
    expect(findings).toEqual([]);
    expect(summary).toMatchObject({ errorCount: 0, warningCount: 0, noticesCount: 1 });
  });

  it("importação e monofásica citam a discussão no STF e o cronograma mantido", () => {
    for (const fixture of [
      "nfe-calendario-importacao-janeiro-2027",
      "nfe-cr001-monofasica-sem-grupo",
    ]) {
      const [notice] = auditFixture(fixture).notices;
      expect(notice?.message).toContain("está em discussão no STF");
      expect(notice?.message).toContain("o cronograma está mantido");
      expect(notice?.message).not.toMatch(/já é obrigatóri|já era obrigatóri|10,4%/);
    }
  });

  it("a CBS que o comunicado orienta é a da tabela oficial de 2027", () => {
    const rate = findCbsRate("2027-01-15")?.rateBps ?? 0;
    const [notice] = auditFixture("nfe-calendario-tributada-janeiro-2027").notices;
    expect(notice?.message).toContain(
      `orienta destacar ${(rate / 100).toLocaleString("pt-BR")}% de CBS e 0,1% de IBS`,
    );
  });

  it("dá o mesmo aviso, sem comparar com a orientação, seja qual for a alíquota informada", () => {
    const messages = new Set<string>();
    for (const [ibsUfRate, ibsMunRate, cbsRate] of [
      ["0.1000", "0.0000", "0.9000"],
      ["0.0500", "0.0500", "10.4000"],
      ["0.0000", "0.0000", "0.0000"],
    ] as const) {
      const { findings, notices } = auditAt("2027-02-28", {
        inner: buildGIbsCbs({ ibsUfRate, ibsMunRate, cbsRate }),
      });
      expect(notices).toHaveLength(1);
      expect(notices[0]).toMatchObject({ itemNumber: null, group: "pCBS" });
      expect(findings.filter(({ ruleCode }) => ruleCode === "CR007")).toEqual([]);
      messages.add(notices[0]?.message ?? "");
    }
    expect(messages.size).toBe(1);
  });

  it("dá o mesmo aviso em compra governamental e na Zona Franca, sem citar o art. 473", () => {
    const zfm = buildGIbsCbs({ cbsRate: "0.0000" }).replace("</pCBS>", "</pCBS><gALCZFMCBS/>");
    for (const options of [{ inner: buildGIbsCbs(), ide: GOV_IDE }, { inner: zfm }]) {
      const rateNotices = auditAt("2027-01-15", options).notices.filter(
        (notice) => notice.group === "pCBS",
      );
      expect(rateNotices).toHaveLength(1);
      expect(rateNotices[0]?.message).toContain("aguarda ato da Receita Federal e do CGIBS");
      expect(rateNotices[0]?.message).not.toContain("art. 473");
    }
  });

  it("mantém o erro de cálculo, sem citar multa nem as regras de 2027 (arts. 344, 347 e 472)", () => {
    const articlesAt = (day: string) =>
      auditAt(day, {
        ide: GOV_IDE,
        inner: buildGIbsCbs({
          ibsUfRate: "0.0500",
          ibsMunRate: "0.0500",
          ibsUfValue: "0.00",
          cbsValue: "1.00",
        }),
      })
        .findings.filter(({ ruleCode }) => ruleCode === "CR004" || ruleCode === "CR005")
        .flatMap((finding) => finding.legalBasis.articles);
    const transition = /art\. (341-F|344|347|472)\b/;

    const inFebruary = articlesAt("2027-02-28");
    expect(inFebruary.length).toBeGreaterThan(0);
    expect(inFebruary.filter((article) => transition.test(article))).toEqual([]);
    expect(articlesAt("2027-03-01").filter((article) => transition.test(article))).not.toEqual([]);
  });

  it("não alcança o regime normal sem IBSCBS, obrigado desde 03/08/2026", () => {
    const xml = fs
      .readFileSync(path.join(FIXTURES_DIR, "nfe-calendario-importacao-janeiro-2027.xml"), "utf8")
      .replace("<CFOP>3102", "<CFOP>5102");
    expect(auditNfeXml(xml).findings.map((finding) => finding.field)).toEqual(["IBSCBS"]);
  });
});
