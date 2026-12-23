import { describe, expect, it } from "vitest";
import { auditNfeXml } from "../src/index.js";
import type { AuditNotice } from "../src/index.js";
import { buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import type { NfeOptions } from "./nfe-builder.js";

interface Rates {
  readonly uf: string;
  readonly mun: string;
  readonly cbs: string;
}

const RATE_TAGS = ["pIBSUF", "pIBSMun", "pCBS"];
const RATES_2026: Rates = { uf: "0.1000", mun: "0.0000", cbs: "0.9000" };
/** CBS: 10,5% da Resolução do Senado Federal nº 61/2026 menos 0,1 ponto (LC 214/2025, art. 347). */
const RATES_2027: Rates = { uf: "0.0500", mun: "0.0500", cbs: "10.4000" };

function rateNotices(
  issuedAt: string,
  rates: Rates,
  overrides: Partial<NfeOptions> & { readonly cbsExtra?: string } = {},
): readonly AuditNotice[] {
  const inner = buildGIbsCbs({
    ibsUfRate: rates.uf,
    ibsMunRate: rates.mun,
    cbsRate: rates.cbs,
  }).replace("</pCBS>", `</pCBS>${overrides.cbsExtra ?? ""}`);
  const xml = buildNfe({
    cst: "000",
    cClassTrib: "000001",
    issuedAt: `${issuedAt}T12:00:00-03:00`,
    inner,
    ...overrides,
  });
  return auditNfeXml(xml).notices.filter((notice) => RATE_TAGS.includes(notice.group));
}

function summarize(notices: readonly AuditNotice[]): readonly string[] {
  return notices.map((notice) => `${notice.itemNumber ?? "nota"} ${notice.group}`);
}

const CBS_UNKNOWN = "nota pCBS";
const GOV =
  "<finNFe>1</finNFe><gCompraGov><tpEnteGov>2</tpEnteGov><pRedutor>0.0000</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>";

describe("alíquota nominal", () => {
  it.each<[string, string, Rates, readonly string[]]>([
    ["2026 com alíquotas legais", "2026-12-31", RATES_2026, []],
    ["2025 com as alíquotas de 2026 (NT)", "2025-12-31", RATES_2026, []],
    ["2026 com CBS de 0,01%", "2026-06-15", { ...RATES_2026, cbs: "0.0100" }, ["1 pCBS"]],
    ["2026 com CBS zero", "2026-06-15", { ...RATES_2026, cbs: "0.0000" }, ["1 pCBS"]],
    ["2026 com IBS municipal", "2026-06-15", { ...RATES_2026, mun: "0.0500" }, ["1 pIBSMun"]],
    ["março de 2027 com alíquotas legais", "2027-03-01", RATES_2027, []],
    ["dezembro de 2027 com alíquotas legais", "2027-12-31", RATES_2027, []],
    ["2027 com a CBS de referência", "2027-06-15", { ...RATES_2027, cbs: "10.5000" }, ["1 pCBS"]],
    ["2028, sem CBS publicada", "2028-01-01", RATES_2027, [CBS_UNKNOWN]],
    ["março de 2027 com alíquotas de 2026", "2027-03-01", RATES_2026, ["1 pIBSUF", "1 pIBSMun", "1 pCBS"]],
    ["bimestre adiado com alíquotas de 2026", "2027-01-01", RATES_2026, [CBS_UNKNOWN]],
    ["bimestre adiado com IBS de 2027", "2027-02-28", RATES_2027, [CBS_UNKNOWN]],
    ["2029, sem alíquota em lei", "2029-01-01", RATES_2027, [CBS_UNKNOWN]],
  ])("%s", (_label, issuedAt, rates, expected) => {
    expect(summarize(rateNotices(issuedAt, rates))).toEqual(expected);
  });

  it("é aviso, com a alíquota informada, a prevista e a fonte legal", () => {
    const [notice] = rateNotices("2026-06-15", { ...RATES_2026, cbs: "0.0100" });
    expect(notice?.code).toBe("NOT_CHECKED");
    expect(notice?.message).toContain("0,0100%");
    expect(notice?.message).toContain("0,9000%: LC 214/2025, art. 346");
    expect(notice?.message).toContain("1037");
  });

  it("cita a lei e a resolução na CBS de 2027", () => {
    const [notice] = rateNotices("2027-03-01", { ...RATES_2027, cbs: "10.5000" });
    expect(notice?.message).toContain(
      "10,4000%: LC 214/2025, art. 347, com a Resolução do Senado Federal nº 61, de 2026",
    );
  });

  it("não informa número para a CBS de 2028 e nomeia os tributos sem alíquota oficial", () => {
    const [cbsOnly] = rateNotices("2028-06-01", RATES_2027);
    expect(cbsOnly?.message).toContain("Alíquota nominal da CBS não conferida");
    expect(cbsOnly?.message).not.toContain("%");
    const [both] = rateNotices("2029-06-01", RATES_2027);
    expect(both?.message).toContain("Alíquota nominal do IBS e da CBS não conferida");
  });

  it("dá um só aviso por nota, mesmo com vários itens", () => {
    const xml = buildNfe({
      cst: "000",
      cClassTrib: "000001",
      issuedAt: "2028-06-15T12:00:00-03:00",
      inner: buildGIbsCbs({ ibsUfRate: "0.0500", ibsMunRate: "0.0500", cbsRate: "1.0000" }),
    }).replace(/<det nItem="1">.*<\/det>/, (det) => det + det.replace('nItem="1"', 'nItem="2"'));
    const { notices } = auditNfeXml(xml);
    expect(summarize(notices)).toEqual([CBS_UNKNOWN]);
  });

  it("em tributação regular a alíquota do item deve ser zero, em qualquer ano", () => {
    const regular = { cst: "550", cClassTrib: "550001" };
    const zero = { uf: "0.0000", mun: "0.0000", cbs: "0.0000" };
    expect(rateNotices("2026-06-15", zero, regular)).toEqual([]);
    expect(rateNotices("2027-06-15", zero, regular)).toEqual([]);
    expect(summarize(rateNotices("2026-06-15", RATES_2026, regular))).toEqual([
      "1 pIBSUF",
      "1 pCBS",
    ]);
  });

  it.each([
    ["devolução", "<finNFe>4</finNFe>"],
    ["complementar", "<finNFe>2</finNFe>"],
    ["crédito 03", "<finNFe>5</finNFe><tpNFCredito>03</tpNFCredito>"],
    ["débito 09", "<finNFe>6</finNFe><tpNFDebito>09</tpNFDebito>"],
  ])("%s com IBS de outro ano: manda conferir com a nota de origem", (_label, ide) => {
    const [notice] = rateNotices("2027-06-15", { ...RATES_2027, uf: "0.1000" }, { ide });
    expect(notice?.group).toBe("pIBSUF");
    expect(notice?.message).toContain("não se aplica a esta finalidade");
    expect(notice?.message).not.toContain("pode rejeitar");
  });

  it.each([
    ["devolução", "<finNFe>4</finNFe>"],
    ["complementar", "<finNFe>2</finNFe>"],
    ["crédito 01", "<finNFe>5</finNFe><tpNFCredito>01</tpNFCredito>"],
    ["crédito 03", "<finNFe>5</finNFe><tpNFCredito>03</tpNFCredito>"],
    ["crédito 04", "<finNFe>5</finNFe><tpNFCredito>04</tpNFCredito>"],
    ["crédito 06", "<finNFe>5</finNFe><tpNFCredito>06</tpNFCredito>"],
    ["débito 04", "<finNFe>6</finNFe><tpNFDebito>04</tpNFDebito>"],
    ["débito 09", "<finNFe>6</finNFe><tpNFDebito>09</tpNFDebito>"],
  ])("%s com CBS de 2026 em 2027: não fala em rejeição (UB56-20, exceção 2)", (_label, ide) => {
    const [notice] = rateNotices("2027-06-15", { ...RATES_2027, cbs: "0.9000" }, { ide });
    expect(notice?.group).toBe("pCBS");
    expect(notice?.message).toContain("regra UB56-20 da NT 2025.002 não se aplica");
    expect(notice?.message).not.toContain("pode rejeitar");
  });

  it("cita a regra da CBS de cada período", () => {
    const [in2026] = rateNotices("2026-06-15", { ...RATES_2026, cbs: "0.0100" });
    expect(in2026?.message).toContain("regra UB56-10");
    const [in2027] = rateNotices("2027-06-15", { ...RATES_2027, cbs: "10.5000" });
    expect(in2027?.message).toContain("rejeição 1037, NT 2025.002 v1.61, regra UB56-20");
  });

  it("em 2026, a devolução não dispensa a CBS (UB56-10), só o IBS", () => {
    const ide = "<finNFe>4</finNFe>";
    const [cbs] = rateNotices("2026-06-15", { ...RATES_2026, cbs: "0.0100" }, { ide });
    expect(cbs?.message).toContain("rejeição 1037");
    const [ibs] = rateNotices("2026-06-15", { ...RATES_2026, uf: "0.0500" }, { ide });
    expect(ibs?.message).toContain("não se aplica a esta finalidade");
  });

  it("aceita CBS zero em área incentivada e na transição do art. 408", () => {
    const zeroCbs = { ...RATES_2026, cbs: "0.0000" };
    for (const cbsExtra of ["<gALCZFMCBS/>", "<indTransicao408>1</indTransicao408>"]) {
      expect(rateNotices("2026-06-15", zeroCbs, { cbsExtra })).toEqual([]);
    }
    expect(
      rateNotices("2027-06-15", { ...RATES_2027, cbs: "0.0000" }, { cbsExtra: "<gALCZFMCBS/>" }),
    ).toEqual([]);
  });

  it("não compara o IBS de compra governamental a partir de 2027", () => {
    expect(summarize(rateNotices("2026-06-15", RATES_2026, { ide: GOV }))).toEqual([]);
    const [notice, ...others] = rateNotices("2027-06-15", RATES_2026, { ide: GOV });
    expect(others).toEqual([]);
    expect(notice?.message).toContain("do IBS e da CBS");
  });

  it.each<[string, string, string, readonly string[]]>([
    ["39,7% em março de 2027", "2027-03-01", "39.7000", []],
    ["25% em março de 2027", "2027-03-01", "25.0000", ["nota pRedutor"]],
    ["zero em dezembro de 2027", "2027-12-31", "0.0000", ["nota pRedutor"]],
    ["25% no bimestre adiado", "2027-02-28", "25.0000", []],
    ["25% em 2026", "2026-12-31", "25.0000", []],
    ["25% em 2028, sem redutor publicado", "2028-01-01", "25.0000", []],
  ])("redutor de compra governamental: %s", (_label, issuedAt, reducer, expected) => {
    const xml = buildNfe({
      cst: "000",
      cClassTrib: "000001",
      issuedAt: `${issuedAt}T12:00:00-03:00`,
      ide: GOV.replace("0.0000", reducer),
      inner: buildGIbsCbs(),
    });
    const notices = auditNfeXml(xml).notices.filter((notice) => notice.group === "pRedutor");
    expect(summarize(notices)).toEqual(expected);
    if (expected.length > 0) {
      expect(notices[0]?.message).toContain("39,7000%: Resolução do Senado Federal nº 61, de 2026");
      expect(notices[0]?.message).toContain("art. 472, parágrafo único");
    }
  });

  it("não repete aviso quando o código do item já é erro ou não há data válida", () => {
    const wrong = { ...RATES_2026, cbs: "0.0100" };
    expect(rateNotices("2026-06-15", wrong, { cst: "999" })).toEqual([]);
    expect(rateNotices("2026-06-15", wrong, { cst: "410", cClassTrib: "410001" })).toEqual([]);
    expect(rateNotices("2026-06-15", wrong, { issuedAt: "15/06/2026" })).toEqual([]);
  });
});
