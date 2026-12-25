import { describe, expect, it } from "vitest";
import { auditNfeXml } from "../src/index.js";
import { DEFAULT_TOTAL, EMPTY_TOTAL, buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import type { GIbsCbsOptions, NfeOptions } from "./nfe-builder.js";

/**
 * Fixa o resultado nos dias em que o calendário das regras muda ou pode mudar (issue #43). Um
 * teste que falhe aqui indica mudança de data: só deve ser ajustado com a fonte oficial citada.
 *
 * Janeiro e fevereiro de 2027 seguem o acordo nas ADIs 8.053 e 8.071 (cláusulas 1.2 a 1.6 e 2.2),
 * homologado em 21/12/2026 e sujeito a referendo do plenário do STF: sem alíquota a comparar, e
 * aviso em vez de erro na importação e na monofásica sem o grupo.
 */
const DAYS = ["2026-12-31", "2027-01-01", "2027-02-28", "2027-03-01"] as const;

type Outcomes = readonly [string, string, string, string];

interface Scenario extends Partial<NfeOptions> {
  readonly rates?: GIbsCbsOptions;
  readonly isGroupMissing?: boolean;
  readonly cfop?: string;
}

const TAXED = { cst: "000", cClassTrib: "000001" };
const RATES_2026: GIbsCbsOptions = {};
const RATES_2027: GIbsCbsOptions = {
  ibsUfRate: "0.0500",
  ibsUfValue: "0.50",
  ibsMunRate: "0.0500",
  ibsMunValue: "0.50",
  ibsValue: "1.00",
};
/** CBS de 10,4%: LC 214/2025, art. 347, e Resolução do Senado Federal nº 61/2026. */
const FULL_RATES_2027: GIbsCbsOptions = { ...RATES_2027, cbsRate: "10.4000", cbsValue: "104.00" };
/** CR007: a CBS de 2027 é erro porque a tabela oficial a traz em número (IT 2026.002 v2.00). */
const CBS_ERROR = "CR007 IBSCBS.gIBSCBS.gCBS.pCBS";
/** CR007: até 28/02/2027, a NT 2025.002 v1.62 manda aceitar também as alíquotas de 2027. */
const IBS_2027_IN_2026 = "~pIBSUF, ~pIBSMun";
const SIMPLES = "<CRT>1</CRT>";
const EXCESS = "<CRT>2</CRT>";
const HYBRID = "<CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>";
const HYBRID_EXCESS = "<CRT>2</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>";

/** Totais de buildGIbsCbs() com a divisão do IBS entre UF e Município de `rates`. */
function buildTotal(rates: GIbsCbsOptions): string {
  return DEFAULT_TOTAL.replace(
    "<vIBSUF>1.00</vIBSUF>",
    `<vIBSUF>${rates.ibsUfValue ?? "1.00"}</vIBSUF>`,
  )
    .replace("<vIBSMun>0.00</vIBSMun>", `<vIBSMun>${rates.ibsMunValue ?? "0.00"}</vIBSMun>`)
    .replace("<vCBS>9.00</vCBS>", `<vCBS>${rates.cbsValue ?? "9.00"}</vCBS>`);
}

function auditAt(timestamp: string, scenario: Scenario) {
  const { rates, isGroupMissing, cfop, ...options } = scenario;
  let xml = buildNfe({
    ...TAXED,
    ...(rates ? { inner: buildGIbsCbs(rates), total: buildTotal(rates) } : { total: EMPTY_TOTAL }),
    ...options,
    issuedAt: timestamp,
  });
  if (isGroupMissing) {
    xml = xml.replace(/<IBSCBS>.*<\/IBSCBS>/, "").replace(EMPTY_TOTAL, "");
  }
  return auditNfeXml(cfop ? xml.replace("<CFOP>5102", `<CFOP>${cfop}`) : xml);
}

/** "ok", ou os achados e os avisos (com "~") da nota. */
function summarize(timestamp: string, scenario: Scenario): string {
  const { findings, notices } = auditAt(timestamp, scenario);
  return (
    [
      ...findings.map((finding) => `${finding.ruleCode} ${finding.field}`),
      ...notices.map((notice) => `~${notice.group}`),
    ].join(", ") || "ok"
  );
}

const same = (outcome: string): Outcomes => [outcome, outcome, outcome, outcome];

describe("limites do calendário: 31/12/2026, 01/01, 28/02 e 01/03/2027", () => {
  it.each<[string, Scenario, Outcomes]>([
    [
      "tributada com as alíquotas de 2026",
      { rates: RATES_2026 },
      ["ok", "~pCBS", "~pCBS", `${CBS_ERROR}, ~pIBSUF, ~pIBSMun`],
    ],
    [
      "tributada com o IBS de 2027",
      { rates: RATES_2027 },
      [IBS_2027_IN_2026, "~pCBS", "~pCBS", CBS_ERROR],
    ],
    [
      "tributada com o IBS e a CBS de 2027",
      { rates: FULL_RATES_2027 },
      [`${IBS_2027_IN_2026}, ~pCBS`, "~pCBS", "~pCBS", "ok"],
    ],
    ["não tributada", { cst: "410", cClassTrib: "410001" }, same("ok")],
    ["regime normal sem IBSCBS", { isGroupMissing: true }, same("CR001 IBSCBS")],
    [
      "importação sem IBSCBS",
      { isGroupMissing: true, cfop: "3102" },
      ["~IBSCBS", "~IBSCBS", "~IBSCBS", "CR001 IBSCBS"],
    ],
    [
      "monofásica sem gIBSCBSMono",
      { cst: "620", cClassTrib: "620001" },
      ["~gIBSCBSMono", "~gIBSCBSMono", "~gIBSCBSMono", "CR001 IBSCBS.gIBSCBSMono"],
    ],
    [
      "Simples Nacional sem IBSCBS",
      { isGroupMissing: true, emit: SIMPLES },
      ["ok", "ok", "ok", "CR001 IBSCBS"],
    ],
    [
      "Simples Nacional com excesso de sublimite, sem IBSCBS",
      { isGroupMissing: true, emit: EXCESS },
      ["ok", "ok", "ok", "CR001 IBSCBS"],
    ],
    // Ato Conjunto nº 27/2026: o adiamento para 01/03/2027 não cita quem optou pelo regime regular.
    [
      "Simples Nacional com regime regular, sem IBSCBS",
      { isGroupMissing: true, emit: HYBRID },
      ["ok", "~IBSCBS", "~IBSCBS", "CR001 IBSCBS"],
    ],
    [
      "Simples Nacional com excesso e regime regular, sem IBSCBS",
      { isGroupMissing: true, emit: HYBRID_EXCESS },
      ["ok", "~IBSCBS", "~IBSCBS", "CR001 IBSCBS"],
    ],
    [
      "monofásica do Simples Nacional sem gIBSCBSMono",
      { cst: "620", cClassTrib: "620001", emit: SIMPLES, prod: "<cAtivSN>01</cAtivSN>" },
      [
        "~gIBSCBSMono",
        "~cClassTrib, ~gIBSCBSMono",
        "~cClassTrib, ~gIBSCBSMono",
        "CR001 IBSCBS.gIBSCBSMono, ~cClassTrib",
      ],
    ],
    [
      "MEI com IBSCBS",
      { rates: RATES_2026, emit: "<CRT>4</CRT>" },
      same("~IBSCBS"),
    ],
  ])("%s", (_label, scenario, expected) => {
    expect(DAYS.map((day) => summarize(`${day}T12:00:00-03:00`, scenario))).toEqual(expected);
  });

  it("no Simples com regime regular, o aviso não afirma data que o ato não traz", () => {
    const messageAt = (day: string, emit: string, codes = TAXED, isGroupMissing = true) =>
      auditAt(`${day}T12:00:00-03:00`, { ...codes, isGroupMissing, emit }).notices.find(
        ({ group }) => group === "IBSCBS" || group === "gIBSCBSMono",
      )?.message;
    for (const day of ["2027-01-01", "2027-02-28"]) {
      expect(messageAt(day, HYBRID)).toContain("Ato Conjunto RFB/CGIBS nº 27/2026");
      expect(messageAt(day, HYBRID)).toContain("Comunicado Conjunto RFB/CGIBS de 23/12/2026");
      expect(messageAt(day, HYBRID)).toContain("não cria obrigação");
      expect(messageAt(day, HYBRID)).toContain("nenhum ato esclarece");
      const fuel = { cst: "620", cClassTrib: "620001" };
      expect(messageAt(day, HYBRID, fuel, false)).toContain("acordo homologado");
      expect(messageAt(day, HYBRID, fuel, false)).not.toContain("só começa em 01/03/2027");
      expect(messageAt(day, SIMPLES, fuel, false)).toContain("sem regime regular");
      expect(messageAt(day, SIMPLES, fuel, false)).toContain("só começa em 01/03/2027");
    }
  });

  it("o comunicado de 23/12/2026 não transforma em erro a falta do grupo no Simples com regime regular", () => {
    const at = (day: string) =>
      auditAt(`${day}T12:00:00-03:00`, { ...TAXED, isGroupMissing: true, emit: HYBRID });
    for (const day of ["2027-01-01", "2027-02-28"]) {
      const { findings, notices } = at(day);
      expect(findings).toEqual([]);
      expect(notices.map(({ code, group }) => [code, group])).toEqual([
        ["NOT_CHECKED", "IBSCBS"],
      ]);
    }
    expect(at("2026-12-31").notices).toEqual([]);
    expect(at("2027-03-01").findings.map(({ ruleCode }) => ruleCode)).toEqual(["CR001"]);
  });

  it("no Simples com regime regular, finalidade, importação e dado inválido mantêm o aviso próprio", () => {
    const at = "2027-01-15T12:00:00-03:00";
    const messageOf = (scenario: Scenario) =>
      auditAt(at, { isGroupMissing: true, emit: HYBRID, ...scenario }).notices.map(
        ({ message }) => message,
      );
    expect(messageOf({ ide: "<finNFe>4</finNFe>" })).toEqual([
      expect.stringContaining("NF-e referenciada"),
    ]);
    expect(messageOf({ cfop: "3102" })).toEqual([expect.stringContaining("CFOP 3102")]);
    expect(messageOf({ ide: "" })).toEqual([expect.stringContaining("finNFe")]);
    expect(messageOf({ ide: "<finNFe>3</finNFe>" })).toEqual([]);
  });

  it("a virada ocorre à meia-noite do horário informado na nota", () => {
    const scenario = { rates: RATES_2026 };
    expect(summarize("2026-12-31T23:59:59-03:00", scenario)).toBe("ok");
    expect(summarize("2027-01-01T00:00:00-03:00", scenario)).not.toBe("ok");
  });

  it("cita o artigo da alíquota vigente em cada dia", () => {
    const rateArticles = (day: string, rates: GIbsCbsOptions) =>
      auditAt(`${day}T12:00:00-03:00`, { rates: { ...rates, ibsUfValue: "9.00" } })
        .findings.filter((finding) => finding.field.endsWith("vIBSUF"))
        .flatMap((finding) => finding.legalBasis.articles)
        .flatMap((article) => /art\. 34[346]\b/.exec(article) ?? []);
    expect(rateArticles("2026-12-31", RATES_2026)).toEqual(["art. 343"]);
    // No bimestre adiado não há alíquota a afirmar, e por isso não há artigo a citar.
    for (const day of ["2027-01-01", "2027-02-28"]) {
      expect(rateArticles(day, RATES_2027)).toEqual([]);
    }
    expect(rateArticles("2027-03-01", RATES_2027)).toEqual(["art. 344"]);
  });
});
