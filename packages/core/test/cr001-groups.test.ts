import { getAllCsts } from "@audita-reforma/dados";
import { describe, expect, it } from "vitest";
import { auditNfeXml } from "../src/index.js";
import type { AuditResult } from "../src/index.js";
import { DEFAULT_TOTAL, buildGIbsCbs, buildGTribSn, buildNfe } from "./nfe-builder.js";
import type { NfeOptions } from "./nfe-builder.js";

function cr001Of(result: AuditResult): readonly string[] {
  return result.findings
    .filter((finding) => finding.ruleCode === "CR001")
    .map((finding) => `${finding.field} ${/rejeição (\d+)/.exec(finding.message)?.[1]}`);
}

function auditGroups(options: NfeOptions): AuditResult {
  return auditNfeXml(buildNfe(options));
}

const REVERSAL =
  "<gEstornoCred><vIBSEstCred>1.00</vIBSEstCred><vCBSEstCred>1.00</vCBSEstCred></gEstornoCred>";
const TAXED = { cst: "000", cClassTrib: "000001", total: DEFAULT_TOTAL };
const EXEMPT = { cst: "410", cClassTrib: "410001" };

describe("CR001 — grupo exigido pelo código e ausente", () => {
  it.each<[string, NfeOptions, string]>([
    ["800 sem gTransfCred", { cst: "800", cClassTrib: "800001" }, "IBSCBS.gTransfCred 1132"],
    ["811 sem gAjusteCompet", { cst: "811", cClassTrib: "811001" }, "IBSCBS.gAjusteCompet 1170"],
    ["810 sem gCredPresIBSZFM", { cst: "810", cClassTrib: "810001" }, "IBSCBS.gCredPresIBSZFM 1135"],
    [
      "550001 sem gTribRegular",
      { cst: "550", cClassTrib: "550001", inner: buildGIbsCbs() },
      "IBSCBS.gIBSCBS.gTribRegular 1065",
    ],
    ["410030 sem gEstornoCred", { cst: "410", cClassTrib: "410030" }, "IBSCBS.gEstornoCred 1173"],
    [
      "620 sem gIBSCBSMono em 01/03/2027",
      { cst: "620", cClassTrib: "620001", issuedAt: "2027-03-01T00:00:00-03:00" },
      "IBSCBS.gIBSCBSMono 1116",
    ],
  ])("%s", (_label, options, expected) => {
    expect(cr001Of(auditGroups(options))).toEqual([expected]);
  });

  it.each<[string, NfeOptions]>([
    ["800", { cst: "800", cClassTrib: "800001", inner: "<gTransfCred/>" }],
    ["811", { cst: "811", cClassTrib: "811001", inner: "<gAjusteCompet/>" }],
    ["810", { cst: "810", cClassTrib: "810001", inner: "<gCredPresIBSZFM/>" }],
    ["550001", { cst: "550", cClassTrib: "550001", inner: buildGIbsCbs({ extra: "<gTribRegular/>" }) }],
    ["410030", { cst: "410", cClassTrib: "410030", inner: REVERSAL }],
    ["620", { cst: "620", cClassTrib: "620001", inner: "<gIBSCBSMono/>" }],
  ])("%s com o grupo presente: sem erro, com aviso de que não foi conferido", (_label, options) => {
    const result = auditGroups(options);
    expect(cr001Of(result)).toEqual([]);
    expect(result.notices.length).toBeGreaterThan(0);
  });

  it("cita a tabela e o artigo do código que exige o grupo", () => {
    const [byCst] = auditGroups({ cst: "800", cClassTrib: "800001" }).findings;
    expect(byCst?.legalBasis.officialTable?.sourceId).toBe("nfe-it-2025-002-v1.80-cst");
    const [byClass] = auditGroups({ cst: "410", cClassTrib: "410030" }).findings;
    expect(byClass?.legalBasis.officialTable?.sourceId).toContain("cclasstrib");
    expect(byClass?.legalBasis.articles.join(" ")).toContain("Art. 47, § 6º");
  });

  it("aponta só gIBSCBS quando faltam gIBSCBS e o subgrupo gTribRegular", () => {
    expect(cr001Of(auditGroups({ cst: "550", cClassTrib: "550001" }))).toEqual([
      "IBSCBS.gIBSCBS 1022",
    ]);
  });

  it("não deixa outro grupo encobrir a falta de gIBSCBS", () => {
    expect(cr001Of(auditGroups({ ...TAXED, inner: "<gTransfCred/>" }))).toEqual([
      "IBSCBS.gIBSCBS 1022",
      "IBSCBS.gTransfCred 1131",
    ]);
  });

  it("aceita gTribSN no lugar de gIBSCBS só no Simples sem tpRegimeIBSCBS", () => {
    const audit = (emit: string) => auditGroups({ ...TAXED, inner: buildGTribSn(), emit });
    const simples = audit("<CRT>1</CRT>");
    expect(cr001Of(simples)).toEqual([]);
    expect(simples.notices.map((notice) => notice.group)).toEqual(["gTribSN"]);
    expect(cr001Of(audit("<CRT>3</CRT>"))).toEqual(["IBSCBS.gIBSCBS 1022"]);
    expect(cr001Of(audit("<CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>"))).toEqual([
      "IBSCBS.gIBSCBS 1022",
    ]);
  });
});

describe("CR001 — gIBSCBSMono ausente com exigência incerta", () => {
  const mono = { cst: "620", cClassTrib: "620001", issuedAt: "2027-06-15T12:00:00-03:00" };

  it.each<[string, Partial<NfeOptions>]>([
    ["31/12/2026", { issuedAt: "2026-12-31T23:59:59-03:00" }],
    ["sem data", { issuedAt: null }],
    ["devolução", { ide: "<finNFe>4</finNFe>" }],
    ["crédito 03", { ide: "<finNFe>5</finNFe><tpNFCredito>03</tpNFCredito>" }],
    ["crédito 06", { ide: "<finNFe>5</finNFe><tpNFCredito>06</tpNFCredito>" }],
    ["débito 07", { ide: "<finNFe>6</finNFe><tpNFDebito>07</tpNFDebito>" }],
    ["débito 09", { ide: "<finNFe>6</finNFe><tpNFDebito>09</tpNFDebito>" }],
    // Bimestre adiado pelo acordo nas ADIs 8.053 e 8.071
    ["01/01/2027", { issuedAt: "2027-01-01T00:00:00-03:00" }],
    ["28/02/2027", { issuedAt: "2027-02-28T23:59:59-03:00" }],
    [
      "Simples antes de 01/03/2027",
      { issuedAt: "2027-02-28T23:59:59-03:00", emit: "<CRT>1</CRT>" },
    ],
  ])("%s: aviso, sem erro", (_label, overrides) => {
    const result = auditGroups({ ...mono, ...overrides });
    expect(result.findings).toEqual([]);
    expect(result.notices.map((notice) => notice.group)).toContain("gIBSCBSMono");
  });

  it("é erro para o Simples a partir de 01/03/2027 e diz que a rejeição ainda não está ativa", () => {
    const [finding] = auditGroups({
      ...mono,
      issuedAt: "2027-03-01T00:00:00-03:00",
      emit: "<CRT>1</CRT>",
    }).findings;
    expect(finding?.field).toBe("IBSCBS.gIBSCBSMono");
    expect(finding?.message).toContain("ainda não está ativa em produção");
    expect(finding?.message).not.toContain("Seria rejeitada hoje");
  });
});

describe("CR001 — grupo informado que o código não admite", () => {
  it.each<[string, NfeOptions, string]>([
    ["410 com gIBSCBS", { ...EXEMPT, inner: buildGIbsCbs(), total: DEFAULT_TOTAL }, "IBSCBS.gIBSCBS 1021"],
    ["410 com gIBSCBSMono", { ...EXEMPT, inner: "<gIBSCBSMono/>" }, "IBSCBS.gIBSCBSMono 1151"],
    ["410 com gTransfCred", { ...EXEMPT, inner: "<gTransfCred/>" }, "IBSCBS.gTransfCred 1131"],
    ["410 com gAjusteCompet", { ...EXEMPT, inner: "<gAjusteCompet/>" }, "IBSCBS.gAjusteCompet 1169"],
    ["410 com gCredPresIBSZFM", { ...EXEMPT, inner: "<gCredPresIBSZFM/>" }, "IBSCBS.gCredPresIBSZFM 1134"],
    ["410001 com gEstornoCred", { ...EXEMPT, inner: REVERSAL }, "IBSCBS.gEstornoCred 1172"],
    [
      "000001 com gTribRegular",
      { ...TAXED, inner: buildGIbsCbs({ extra: "<gTribRegular/>" }) },
      "IBSCBS.gIBSCBS.gTribRegular 1114",
    ],
  ])("%s", (_label, options, expected) => {
    expect(cr001Of(auditGroups(options))).toEqual([expected]);
  });

  it.each([
    ["2026-12-15", "NOT_CHECKED"],
    ["2027-03-21", "NOT_CHECKED"],
    ["2027-03-22", "error"],
  ])("gEstornoCred em perda por estoque emitida em %s: %s", (issuedAt, expected) => {
    const result = auditGroups({
      ...EXEMPT,
      inner: REVERSAL,
      issuedAt: `${issuedAt}T12:00:00-03:00`,
      ide: "<finNFe>6</finNFe><tpNFDebito>07</tpNFDebito>",
    });
    expect(cr001Of(result)).toEqual(expected === "error" ? ["IBSCBS.gEstornoCred 1172"] : []);
    expect(result.notices.some((notice) => notice.message.includes("22/03/2027"))).toBe(
      expected === "NOT_CHECKED",
    );
  });
});

describe("CR001 — gTribCompraGov e compra governamental", () => {
  const gov =
    "<finNFe>1</finNFe><gCompraGov><tpEnteGov>1</tpEnteGov><pRedutor>0.0000</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>";
  const withGroup = buildGIbsCbs({ extra: "<gTribCompraGov/>" });

  it.each<[string, NfeOptions, readonly string[]]>([
    ["exigido e ausente", { ...TAXED, ide: gov, inner: buildGIbsCbs() }, ["IBSCBS.gIBSCBS.gTribCompraGov 1141"]],
    ["exigido e presente", { ...TAXED, ide: gov, inner: withGroup }, []],
    ["informado sem compra governamental", { ...TAXED, inner: withGroup }, ["IBSCBS.gIBSCBS.gTribCompraGov 1144"]],
    ["dispensado em CST sem tributação", { ...EXEMPT, ide: gov }, []],
  ])("%s", (_label, options, expected) => {
    expect(cr001Of(auditGroups(options))).toEqual(expected);
  });
});

describe("CR001 — indicadores da tabela oficial", () => {
  it("nenhum CST exige ao mesmo tempo gIBSCBS e um grupo que o substitui", () => {
    for (const { code, flags } of getAllCsts()) {
      const exclusive = [
        flags.requiresTaxation,
        flags.monophasic,
        flags.creditTransfer,
        flags.competenceAdjustment,
        flags.presumedCreditIbsZfm,
      ].filter(Boolean);
      expect(exclusive.length, `CST ${code}`).toBeLessThanOrEqual(1);
    }
  });

  it("CST inexistente fica com a CR002, sem achado de grupo", () => {
    const result = auditGroups({ cst: "999", cClassTrib: "000001" });
    expect(cr001Of(result)).toEqual([]);
    expect(result.findings.map((finding) => finding.ruleCode)).toContain("CR002");
  });
});
