import { describe, expect, it } from "vitest";
import {
  auditNfeXml,
  buildBatchReport,
  createInvoiceReportFromAudit,
  getFindingScope,
} from "../src/index.js";
import type { AuditResult } from "../src/index.js";
import { buildGTribSn, buildNfe, buildSimplesTotal } from "./nfe-builder.js";
import type { NfeOptions } from "./nfe-builder.js";

const at = (date: string): string => `${date}T12:00:00-03:00`;
const total = (content: string): string => `<IBSCBSTot>${content}</IBSCBSTot>`;

/** Nota do Simples puro, com gTribSN de R$ 0,10 e R$ 6,00 e o total correspondente. */
function audit(options: Partial<NfeOptions> = {}, items = 1): AuditResult {
  const xml = buildNfe({
    cst: "000",
    cClassTrib: "000001",
    emit: "<CRT>1</CRT>",
    prod: "<cAtivSN>01</cAtivSN>",
    issuedAt: at("2027-03-15"),
    inner: buildGTribSn(),
    total: total(buildSimplesTotal()),
    ...options,
  });
  return auditNfeXml(
    xml.replace(/<det nItem="1">.*<\/det>/, (det) =>
      Array.from({ length: items }, (_, index) => det.replace('"1"', `"${index + 1}"`)).join(""),
    ),
  );
}

const totalsOf = ({ findings, notices }: AuditResult): readonly string[] => [
  ...findings.filter(({ ruleCode }) => ruleCode === "CR006").map(({ field }) => field),
  ...notices.filter(({ message }) => message.includes("total do Simples Nacional")).map(() => "aviso"),
];

const MISSING = { total: total("") };
const UNDUE = { inner: "", cst: "410", cClassTrib: "410001" };
const WRONG = { total: total(buildSimplesTotal("0.11", "5.99")) };
const WRONG_FIELDS = ["IBSCBSTot.gTribSN.vIBSSN", "IBSCBSTot.gTribSN.vCBSSN"];

describe("CR006 — totais do Simples Nacional", () => {
  it("aceita o total igual à soma exata dos itens", () => {
    expect(totalsOf(audit())).toEqual([]);
    expect(totalsOf(audit({ total: total(buildSimplesTotal("0.30", "18.00")) }, 3))).toEqual([]);
  });

  it("conta gIBSSN ausente como zero", () => {
    const inner = buildGTribSn({ ibsValue: null });
    expect(totalsOf(audit({ inner, total: total(buildSimplesTotal("0.00", "6.00")) }))).toEqual([]);
  });

  it("aponta a diferença de 1 centavo, em centavos inteiros, com a rejeição própria", () => {
    const { findings } = audit(WRONG);
    expect(findings).toMatchObject([
      { severity: "error", field: WRONG_FIELDS[0], expectedCents: 10, foundCents: 11, differenceCents: 1 },
      { severity: "error", field: WRONG_FIELDS[1], expectedCents: 600, foundCents: 599, differenceCents: -1 },
    ]);
    expect(findings.map(({ rejection }) => rejection)).toMatchObject([
      { code: "1277", source: "NT 2026.005 v1.01", rule: "W59i-10" },
      { code: "1284", source: "NT 2026.005 v1.01", rule: "W59j-10" },
    ]);
    expect(findings[0]?.action).toContain("R$ 0,10");
    expect(findings[0]?.legalBasis.technicalNote).toBe("NT 2026.005 v1.01, regra W59i-10");
    expect(findings.map((finding) => getFindingScope(finding).tax)).toEqual(["IBS", "CBS"]);
  });

  it("não soma a diferença de total no impacto do lote", () => {
    const report = buildBatchReport([createInvoiceReportFromAudit("a.xml", "a.xml", audit(WRONG))]);
    expect(report.summary.totalIbsAbsoluteDifferenceCents).toBe(0n);
    expect(report.summary.totalCbsAbsoluteDifferenceCents).toBe(0n);
  });

  it("aponta o total ausente (1275), com os valores a informar", () => {
    const [finding, ...others] = audit(MISSING, 2).findings;
    expect(others).toEqual([]);
    expect(finding).toMatchObject({ ruleCode: "CR006", field: "IBSCBSTot.gTribSN", found: "ausente" });
    expect(finding?.rejection).toMatchObject({ code: "1275", source: "NT 2026.005 v1.01", rule: "W59h-10" });
    expect(finding?.action).toContain("vIBSSN de R$ 0,20 e vCBSSN de R$ 12,00");
  });

  it("aponta o total sem nenhum item com o grupo (1276)", () => {
    const [finding, ...others] = audit(UNDUE).findings;
    expect(others).toEqual([]);
    expect(finding).toMatchObject({ field: "IBSCBSTot.gTribSN", found: "informado" });
    expect(finding?.rejection).toMatchObject({ code: "1276", source: "NT 2026.005 v1.01", rule: "W59h-20" });
  });

  it("sem IBSCBSTot, aponta só a falta dele (1119)", () => {
    expect(totalsOf(audit({ total: "" }))).toEqual(["IBSCBSTot"]);
  });
});

describe("CR006 — vigência dos totais do Simples: produção em 14/12/2026", () => {
  it.each<[string, readonly string[], readonly string[], readonly string[]]>([
    ["2026-12-13", ["aviso"], ["aviso"], ["aviso"]],
    ["2026-12-14", WRONG_FIELDS, ["IBSCBSTot.gTribSN"], ["IBSCBSTot.gTribSN"]],
    ["2026-12-31", WRONG_FIELDS, ["IBSCBSTot.gTribSN"], ["IBSCBSTot.gTribSN"]],
    ["2027-01-01", WRONG_FIELDS, ["IBSCBSTot.gTribSN"], ["IBSCBSTot.gTribSN"]],
    ["2027-02-28", WRONG_FIELDS, ["IBSCBSTot.gTribSN"], ["IBSCBSTot.gTribSN"]],
    ["2027-03-01", WRONG_FIELDS, ["IBSCBSTot.gTribSN"], ["IBSCBSTot.gTribSN"]],
  ])("%s", (date, wrong, missing, undue) => {
    const issuedAt = at(date);
    expect(totalsOf(audit({ ...WRONG, issuedAt }))).toEqual(wrong);
    expect(totalsOf(audit({ ...MISSING, issuedAt }))).toEqual(missing);
    expect(totalsOf(audit({ ...UNDUE, issuedAt }))).toEqual(undue);
  });

  it("não confere nota sem data de emissão válida", () => {
    expect(totalsOf(audit({ ...WRONG, issuedAt: null }))).toEqual(["aviso"]);
  });

  it("antes da vigência, a nota sem o grupo não recebe aviso", () => {
    const issuedAt = at("2026-12-13");
    expect(totalsOf(audit({ inner: "", total: total(""), issuedAt }))).toEqual([]);
  });
});

describe("CR006 — totais do Simples em nota que depende de outra", () => {
  it.each([
    ["devolução", "<finNFe>4</finNFe>"],
    ["complementar", "<finNFe>2</finNFe>"],
    ["crédito 03", "<finNFe>5</finNFe><tpNFCredito>03</tpNFCredito>"],
    ["crédito 06", "<finNFe>5</finNFe><tpNFCredito>06</tpNFCredito>"],
    ["débito 09", "<finNFe>6</finNFe><tpNFDebito>09</tpNFDebito>"],
    ["sem finalidade", ""],
  ])("%s: compara os valores, mas não exige nem proíbe o grupo", (_label, ide) => {
    expect(totalsOf(audit({ ide }))).toEqual([]);
    expect(totalsOf(audit({ ...WRONG, ide }))).toEqual(WRONG_FIELDS);
    expect(totalsOf(audit({ ...MISSING, ide }))).toEqual(["aviso"]);
    expect(totalsOf(audit({ ...UNDUE, ide }))).toEqual(["aviso"]);
  });
});
