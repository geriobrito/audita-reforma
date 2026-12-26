import { describe, expect, it } from "vitest";
import { auditNfeXml, sumItemTaxDifferences } from "../src/index.js";
import type { AuditFinding, AuditNotice } from "../src/index.js";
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

type Overrides = Partial<NfeOptions> & { readonly cbsExtra?: string };

function auditRates(issuedAt: string, rates: Rates, overrides: Overrides = {}) {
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
  return auditNfeXml(xml);
}

function rateNotices(...args: Parameters<typeof auditRates>): readonly AuditNotice[] {
  return auditRates(...args).notices.filter((notice) => RATE_TAGS.includes(notice.group));
}

function rateErrors(...args: Parameters<typeof auditRates>): readonly AuditFinding[] {
  return auditRates(...args).findings.filter((finding) => finding.ruleCode === "CR007");
}

/** Erros ("erro 1 pCBS") e avisos ("1 pCBS" ou "nota pCBS") de alíquota nominal da nota. */
function outcome(...args: Parameters<typeof auditRates>): readonly string[] {
  return [
    ...rateErrors(...args).map(
      (finding) => `erro ${finding.itemNumber} ${finding.field.split(".").at(-1)}`,
    ),
    ...summarize(rateNotices(...args)),
  ];
}

function summarize(notices: readonly AuditNotice[]): readonly string[] {
  return notices.map((notice) => `${notice.itemNumber ?? "nota"} ${notice.group}`);
}

const CBS_UNKNOWN = "nota pCBS";
const GOV =
  "<finNFe>1</finNFe><gCompraGov><tpEnteGov>2</tpEnteGov><pRedutor>0.0000</pRedutor><tpOperGov>1</tpOperGov></gCompraGov>";

function reducerNotices(
  issuedAt: string,
  reducer: string,
  emit = "<CRT>3</CRT>",
): readonly AuditNotice[] {
  const xml = buildNfe({
    cst: "000",
    cClassTrib: "000001",
    issuedAt: `${issuedAt}T12:00:00-03:00`,
    ide: GOV.replace("0.0000", reducer),
    emit,
    inner: buildGIbsCbs(),
  });
  return auditNfeXml(xml).notices.filter((notice) => notice.group === "pRedutor");
}

const govIde = (code: string) => GOV.replace("<tpEnteGov>2<", `<tpEnteGov>${code}<`);

describe("CR007 — alíquota nominal", () => {
  it.each<[string, string, Rates, readonly string[]]>([
    ["2026 com alíquotas legais", "2026-12-31", RATES_2026, []],
    ["2025 com as alíquotas de 2026 (NT)", "2025-12-31", RATES_2026, []],
    ["2025 com CBS de 0,01%: aviso", "2025-12-31", { ...RATES_2026, cbs: "0.0100" }, ["1 pCBS"]],
    ["2026 com CBS de 0,01%", "2026-01-01", { ...RATES_2026, cbs: "0.0100" }, ["erro 1 pCBS"]],
    ["2026 com CBS zero", "2026-12-31", { ...RATES_2026, cbs: "0.0000" }, ["erro 1 pCBS"]],
    ["2026 com IBS da UF de 2027: aviso", "2026-06-15", { ...RATES_2026, uf: "0.0500" }, ["1 pIBSUF"]],
    ["2026 com IBS municipal de 2027: aviso", "2026-06-15", { ...RATES_2026, mun: "0.0500" }, ["1 pIBSMun"]],
    ["2026 com CBS de 2027: aviso", "2026-12-24", { ...RATES_2026, cbs: "10.4000" }, ["1 pCBS"]],
    ["1º dia de 2026 com alíquotas de 2027", "2026-01-01", RATES_2027, ["1 pIBSUF", "1 pIBSMun", "1 pCBS"]],
    ["último dia de 2026 com alíquotas de 2027", "2026-12-31", RATES_2027, ["1 pIBSUF", "1 pIBSMun", "1 pCBS"]],
    // Nem a de 2026 nem a de 2027: continua erro, inclusive a CBS de referência e a do ente trocado.
    ["2026 com IBS da UF de 0,06%", "2026-12-31", { ...RATES_2026, uf: "0.0600" }, ["erro 1 pIBSUF"]],
    ["2026 com IBS da UF zero", "2026-12-31", { ...RATES_2026, uf: "0.0000" }, ["erro 1 pIBSUF"]],
    ["2026 com IBS municipal de 0,1%", "2026-12-31", { ...RATES_2026, mun: "0.1000" }, ["erro 1 pIBSMun"]],
    ["2026 com a CBS de referência", "2026-12-31", { ...RATES_2026, cbs: "10.5000" }, ["erro 1 pCBS"]],
    ["2026 com CBS de 10,3999%", "2026-12-31", { ...RATES_2026, cbs: "10.3999" }, ["erro 1 pCBS"]],
    ["2026 com IBS de 2027 e CBS de 1%", "2026-12-31", { ...RATES_2027, cbs: "1.0000" }, ["erro 1 pCBS", "1 pIBSUF", "1 pIBSMun"]],
    ["março de 2027 com alíquotas legais", "2027-03-01", RATES_2027, []],
    ["dezembro de 2027 com alíquotas legais", "2027-12-31", RATES_2027, []],
    ["2027 com a CBS de referência", "2027-06-15", { ...RATES_2027, cbs: "10.5000" }, ["erro 1 pCBS"]],
    ["2028, sem CBS publicada", "2028-01-01", RATES_2027, [CBS_UNKNOWN]],
    ["março de 2027 com alíquotas de 2026", "2027-03-01", RATES_2026, ["erro 1 pCBS", "1 pIBSUF", "1 pIBSMun"]],
    ["bimestre adiado com alíquotas de 2026", "2027-01-01", RATES_2026, [CBS_UNKNOWN]],
    ["bimestre adiado com IBS de 2027", "2027-02-28", RATES_2027, [CBS_UNKNOWN]],
    ["bimestre adiado com alíquota de nenhum dos anos", "2027-02-28", { ...RATES_2027, cbs: "1.0000" }, [CBS_UNKNOWN]],
    ["2029, sem alíquota em lei", "2029-01-01", RATES_2027, [CBS_UNKNOWN]],
  ])("%s", (_label, issuedAt, rates, expected) => {
    expect(outcome(issuedAt, rates)).toEqual(expected);
  });

  it("em 2026 é erro, com a alíquota informada, a prevista, a lei e a tabela oficial", () => {
    const [finding, ...others] = rateErrors("2026-06-15", { ...RATES_2026, cbs: "0.0100" });
    expect(others).toEqual([]);
    expect(finding).toMatchObject({
      severity: "error",
      field: "IBSCBS.gIBSCBS.gCBS.pCBS",
      expected: "0,9000%",
      found: "0,0100%",
    });
    expect(finding?.message).toContain("(0,0100%) diferente da prevista (0,9000%: LC 214/2025, art. 346)");
    expect(finding?.rejection).toMatchObject({ code: "1037", rule: "UB56-10" });
    expect(finding?.differenceCents).toBeUndefined();
    expect(finding?.legalBasis.articles[0]).toContain("art. 346");
    expect(finding?.legalBasis.officialTable).toMatchObject({
      sourceId: "nfe-it-2026-002-v2.00-pcbs",
      documentVersion: "IT 2026.002 v2.00",
    });
  });

  it("alíquota de 2027 em nota de 2026: explica a lei e a NT, sem falar em rejeição hoje", () => {
    const [uf, mun, cbs] = rateNotices("2026-12-28", RATES_2027);
    for (const notice of [uf, mun, cbs]) {
      expect(notice?.message).toContain("É a alíquota de 2027.");
      expect(notice?.message).toContain("A lei fixa 0,1% de IBS e 0,9% de CBS para 2026");
      expect(notice?.message).toContain("NT 2025.002 v1.62 manda aceitar as alíquotas de 2026 e as de 2027");
      expect(notice?.message).toContain("até 28/02/2027");
      expect(notice?.message).not.toContain("rejeitada hoje");
      expect(notice?.message).not.toContain("pode rejeitar");
    }
    expect(uf?.message).toContain("(0,0500%) diferente da prevista (0,1000%: LC 214/2025, art. 343)");
    expect(uf?.message).toContain("regra UB18-10, exceção 4");
    expect(mun?.message).toContain("regra UB37-10, exceção 4");
    expect(cbs?.message).toContain("regra UB56-20, exceção 7");
    expect(cbs?.message).toContain("UB56-10, própria da CBS de 2026, não foi reescrita");
    // Nota de 2025: a lei de 2026 não se aplica, e o texto não a cita.
    const [old] = rateNotices("2025-12-31", RATES_2027);
    expect(old?.message).toContain("manda aceitar as alíquotas de 2026 e as de 2027");
    expect(old?.message).not.toContain("A lei fixa");
  });

  it("a aceitação não alcança a tributação regular nem a alíquota concentrada no comprador", () => {
    const regular = { cst: "550", cClassTrib: "550001" };
    expect(outcome("2026-12-28", RATES_2027, regular)).toEqual([
      "erro 1 pIBSUF",
      "erro 1 pIBSMun",
      "erro 1 pCBS",
    ]);
    // Em 2026, a compra governamental segue as alíquotas comuns; a concentração só vale em 2027.
    const ide = govIde("1");
    expect(outcome("2026-12-28", RATES_2027, { ide })).toEqual(["1 pIBSUF", "1 pIBSMun", "1 pCBS"]);
    expect(outcome("2026-12-28", { uf: "0.0000", mun: "0.0000", cbs: "10.5000" }, { ide })).toEqual([
      "erro 1 pIBSUF",
      "erro 1 pCBS",
    ]);
  });

  it("no IBS, cita a lei e não a tabela, que só traz a CBS", () => {
    const [finding] = rateErrors("2026-06-15", { ...RATES_2026, uf: "0.0600" });
    expect(finding?.legalBasis.articles[0]).toContain("art. 343");
    expect(finding?.legalBasis.technicalNote).toContain("UB18-10");
    expect(finding?.legalBasis.officialTable).toBeUndefined();
  });

  it("em 2027, a CBS é erro pela tabela oficial, e o IBS é aviso; em 2028, tudo é aviso", () => {
    const wrong = { uf: "0.1000", mun: "0.0000", cbs: "10.5000" };
    expect(outcome("2027-06-15", wrong)).toEqual(["erro 1 pCBS", "1 pIBSUF", "1 pIBSMun"]);
    expect(rateErrors("2028-06-15", wrong)).toEqual([]);
  });

  it("nota de homologação de 2026 recebe aviso com qualquer alíquota, e a de produção não", () => {
    const wrong = { ...RATES_2026, cbs: "1.0000" };
    const at = (tpAmb: string) => ({ ide: `<tpAmb>${tpAmb}</tpAmb><finNFe>1</finNFe>` });
    expect(outcome("2026-12-15", wrong, at("1"))).toEqual(["erro 1 pCBS"]);
    expect(outcome("2026-12-15", wrong, at("2"))).toEqual(["1 pCBS"]);
    expect(outcome("2026-12-15", RATES_2027, at("2"))).toEqual(["1 pIBSUF", "1 pIBSMun", "1 pCBS"]);
    expect(rateNotices("2026-12-15", RATES_2027, at("2"))[0]?.message).toContain("homologação");
  });

  it.each([
    ["Simples com excesso de sublimite, sem regime informado", "<CRT>2</CRT>", "1 pCBS"],
    [
      "Simples com excesso de sublimite, no regime regular",
      "<CRT>2</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>",
      "erro 1 pCBS",
    ],
    ["regime normal", "<CRT>3</CRT>", "erro 1 pCBS"],
  ])("CBS de 2026 por regime do emitente: %s", (_label, emit, expected) => {
    expect(outcome("2026-06-15", { ...RATES_2026, cbs: "0.0100" }, { emit })).toEqual([expected]);
  });

  it.each([
    ["devolução", "<finNFe>4</finNFe>"],
    ["complementar", "<finNFe>2</finNFe>"],
    ["crédito 03", "<finNFe>5</finNFe><tpNFCredito>03</tpNFCredito>"],
    ["débito 04", "<finNFe>6</finNFe><tpNFDebito>04</tpNFDebito>"],
  ])("%s em 2026: a NT dispensa o IBS, mas não a CBS", (_label, ide) => {
    const wrong = { uf: "0.0500", mun: "0.0500", cbs: "0.0100" };
    expect(outcome("2026-06-15", wrong, { ide })).toEqual([
      "erro 1 pCBS",
      "1 pIBSUF",
      "1 pIBSMun",
    ]);
  });

  it("código que a tabela oficial traz como \"Sem alíquota\" recebe aviso, não erro", () => {
    const energy = { cst: "510", cClassTrib: "510001" };
    expect(outcome("2026-06-15", { ...RATES_2026, cbs: "0.0000" }, energy)).toEqual(["1 pCBS"]);
  });

  it("não soma a divergência de alíquota nas diferenças de imposto do lote", () => {
    const result = auditRates("2026-06-15", { ...RATES_2026, cbs: "0.0100" }, {});
    const rateOnly = result.findings.filter((finding) => finding.ruleCode === "CR007");
    expect(sumItemTaxDifferences(rateOnly)).toMatchObject({
      cbsDifferenceCents: 0n,
      cbsAbsoluteDifferenceCents: 0n,
    });
  });

  it("cita a lei e a resolução na CBS de 2027", () => {
    const [finding] = rateErrors("2027-03-01", { ...RATES_2027, cbs: "10.5000" });
    expect(finding?.message).toContain(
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
    expect(outcome("2026-06-15", zero, regular)).toEqual([]);
    expect(outcome("2026-06-15", RATES_2026, regular)).toEqual(["erro 1 pIBSUF", "erro 1 pCBS"]);
    expect(rateErrors("2026-06-15", RATES_2026, regular)[0]?.message).toContain(
      "0,0000%: o cClassTrib exige tributação regular",
    );
    expect(outcome("2027-06-15", RATES_2027, regular)).toEqual(["1 pIBSUF", "1 pIBSMun", "1 pCBS"]);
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
    expect(notice?.action).toContain("nota de origem");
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
    const [in2026] = rateErrors("2026-06-15", { ...RATES_2026, cbs: "0.0100" });
    expect(in2026?.rejection).toMatchObject({ code: "1037", rule: "UB56-10" });
    const [in2027] = rateErrors("2027-06-15", { ...RATES_2027, cbs: "10.5000" });
    expect(in2027?.rejection).toMatchObject({ code: "1037", rule: "UB56-20" });
  });

  it("aceita CBS zero em área incentivada e na transição do art. 408", () => {
    const zeroCbs = { ...RATES_2026, cbs: "0.0000" };
    for (const cbsExtra of ["<gALCZFMCBS/>", "<indTransicao408>1</indTransicao408>"]) {
      expect(outcome("2026-06-15", zeroCbs, { cbsExtra })).toEqual([]);
    }
    expect(
      rateNotices("2027-06-15", { ...RATES_2027, cbs: "0.0000" }, { cbsExtra: "<gALCZFMCBS/>" }),
    ).toEqual([]);
  });

  it.each<[string, string, Rates, readonly string[]]>([
    ["União", "1", { uf: "0.0000", mun: "0.0000", cbs: "10.5000" }, ["1 pIBSUF", "1 pIBSMun", "1 pCBS"]],
    ["Estado", "2", { uf: "0.1000", mun: "0.0000", cbs: "10.4000" }, ["1 pIBSUF", "1 pIBSMun"]],
    ["Distrito Federal", "3", { uf: "0.1000", mun: "0.0000", cbs: "10.4000" }, ["1 pIBSUF", "1 pIBSMun"]],
    ["Município", "4", { uf: "0.0000", mun: "0.1000", cbs: "10.4000" }, ["1 pIBSUF", "1 pIBSMun"]],
  ])("compra governamental, %s: a alíquota se concentra no comprador", (buyer, code, legal, common) => {
    const ide = govIde(code);
    for (const date of ["2027-03-01", "2027-12-31"]) {
      expect(outcome(date, legal, { ide })).toEqual([]);
      // Alíquotas comuns, sem a concentração do art. 473.
      expect(outcome(date, RATES_2027, { ide })).toEqual(common);
    }
    // Em 2028, o IBS continua conferido, e a CBS depende de resolução ainda não publicada.
    expect(outcome("2028-06-15", legal, { ide })).toEqual([CBS_UNKNOWN]);
    // Em 2026, valem as alíquotas comuns (art. 372, I, "a"); de 2029 em diante, falta a alíquota.
    expect(outcome("2026-12-31", RATES_2026, { ide })).toEqual([]);
    expect(outcome("2029-01-01", legal, { ide })).toEqual([CBS_UNKNOWN]);
    // O bimestre adiado não compara alíquota nenhuma.
    expect(outcome("2027-02-28", legal, { ide })).toEqual([CBS_UNKNOWN]);

    const [notice] = rateNotices("2027-06-15", RATES_2027, { ide });
    expect(notice?.message).toContain(buyer);
    expect(notice?.message).toContain("LC 214/2025, arts. 344, 372 e 473");
    expect(notice?.message).toContain("rejeição 1313, NT 2025.002 v1.62, regra UB18-20");
    expect(notice?.message).toContain("art. 473, § 2º");
  });

  it("mostra a conta da CBS na compra da União", () => {
    const notices = rateNotices("2027-06-15", RATES_2027, { ide: govIde("1") });
    const cbs = notices.find((notice) => notice.group === "pCBS");
    expect(cbs?.message).toContain("diferente da prevista (10,5000%: LC 214/2025, art. 347");
    expect(cbs?.message).toContain("mais o IBS de 0,1000%");
    expect(cbs?.message).toContain("regra UB56-20");
  });

  it.each([
    ["consórcio público", "5", "indicam alíquotas diferentes"],
    ["Comitê Gestor do IBS", "6", "indicam alíquotas diferentes"],
    ["código inexistente", "9", "ente comprador válido"],
  ])("não compara a alíquota de compra governamental: %s", (_label, code, reason) => {
    const [notice, ...others] = rateNotices("2027-06-15", RATES_2027, { ide: govIde(code) });
    expect(others).toEqual([]);
    expect(notice?.message).toContain("Alíquota nominal do IBS e da CBS não conferida");
    expect(notice?.message).toContain(reason);
    expect(notice?.message).not.toContain("%");
  });

  it.each<[string, string, string, readonly string[]]>([
    ["39,7% em março de 2027", "2027-03-01", "39.7000", []],
    ["25% em março de 2027", "2027-03-01", "25.0000", ["nota pRedutor"]],
    ["zero em dezembro de 2027", "2027-12-31", "0.0000", ["nota pRedutor"]],
    ["25% no bimestre adiado", "2027-02-28", "25.0000", []],
    ["25% em 2026", "2026-12-31", "25.0000", []],
  ])("redutor de compra governamental: %s", (_label, issuedAt, reducer, expected) => {
    const notices = reducerNotices(issuedAt, reducer);
    expect(summarize(notices)).toEqual(expected);
    if (expected.length > 0) {
      expect(notices[0]?.message).toContain("39,7000%: Resolução do Senado Federal nº 61, de 2026");
      expect(notices[0]?.action).toContain("art. 472, parágrafo único");
      expect(notices[0]?.action).toContain("dispensa de licitação");
      expect(notices[0]?.action).toContain("alíquota nacionalmente uniforme");
    }
  });

  it.each([
    ["2028-01-01", "39.7000"],
    ["2028-12-31", "0.0000"],
    ["2029-01-01", "25.0000"],
    ["2034-06-15", "39.7000"],
  ])("redutor em %s (%s): não conferido, sem usar o de 2027", (issuedAt, reducer) => {
    const [notice, ...others] = reducerNotices(issuedAt, reducer);
    expect(others).toEqual([]);
    expect(notice).toMatchObject({ code: "NOT_CHECKED", itemNumber: null });
    expect(notice?.message).toContain(`emitida em ${issuedAt.slice(0, 4)}`);
    expect(notice?.message).toContain("arts. 370 e 472");
    expect(notice?.message).not.toContain("Resolução do Senado");
    // O único percentual citado é o que está na nota.
    expect(notice?.message.match(/[\d,]+%/g)).toEqual([`${reducer.replace(".", ",")}%`]);
  });

  it.each<[string, string, readonly string[]]>([
    ["Simples Nacional", "<CRT>1</CRT>", []],
    ["Simples com excesso de sublimite", "<CRT>2</CRT>", []],
    ["MEI", "<CRT>4</CRT>", []],
    ["Simples no regime regular", "<CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>", ["nota pRedutor"]],
    ["regime normal", "<CRT>3</CRT>", ["nota pRedutor"]],
    ["regime não informado", "", ["nota pRedutor"]],
  ])("redutor zero, fornecedor: %s (art. 472, parágrafo único, III)", (_label, emit, expected) => {
    expect(summarize(reducerNotices("2027-06-15", "0.0000", emit))).toEqual(expected);
    expect(summarize(reducerNotices("2028-06-15", "0.0000", emit))).toEqual(expected);
  });

  it("não repete aviso quando o código do item já é erro ou não há data válida", () => {
    const wrong = { ...RATES_2026, cbs: "0.0100" };
    expect(outcome("2026-06-15", wrong, { cst: "999" })).toEqual([]);
    expect(outcome("2026-06-15", wrong, { cst: "410", cClassTrib: "410001" })).toEqual([]);
    expect(outcome("2026-06-15", wrong, { issuedAt: "15/06/2026" })).toEqual([]);
  });
});
