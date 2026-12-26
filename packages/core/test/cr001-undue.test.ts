import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { auditNfeXml } from "../src/index.js";
import type { AuditResult } from "../src/index.js";
import { DEFAULT_TOTAL, buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import type { NfeOptions } from "./nfe-builder.js";

const FIXTURES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../fixtures",
);

const ADJUSTMENT = "<finNFe>3</finNFe>";
const MEI = "<CRT>4</CRT>";

function auditFixture(filename: string): AuditResult {
  return auditNfeXml(fs.readFileSync(path.join(FIXTURES_DIR, filename), "utf8"));
}

/** Item tributado e correto em 15/12/2026, salvo o que for informado. */
function audit(options: Partial<NfeOptions> = {}): AuditResult {
  return auditNfeXml(
    buildNfe({
      cst: "000",
      cClassTrib: "000001",
      inner: buildGIbsCbs(),
      total: DEFAULT_TOTAL,
      ...options,
    }),
  );
}

const at = (date: string): string => `${date}T12:00:00-03:00`;
const summarize = (result: AuditResult): readonly string[] => [
  ...result.findings.map((finding) => `${finding.ruleCode} ${finding.field}`),
  ...result.notices.map((notice) => `aviso ${notice.group}`),
];
const UNDUE = ["CR001 IBSCBS"];
const NOTICE = ["aviso IBSCBS"];

describe("CR001 — IBSCBS indevido: fixtures da issue #36", () => {
  it.each([
    ["ajuste com IBSCBS", "nfe-cr001-ajuste-com-ibscbs.xml", UNDUE],
    ["MEI com IBSCBS", "nfe-cr001-mei-com-ibscbs.xml", NOTICE],
    ["devolução de MEI com IBSCBS", "nfe-cr001-mei-devolucao-com-ibscbs.xml", NOTICE],
    ["ajuste sem IBSCBS", "nfe-cr001-ajuste-sem-ibscbs.xml", []],
    ["MEI sem IBSCBS", "nfe-cr001-mei-sem-ibscbs.xml", []],
    ["regime normal com IBSCBS", "nfe-valida.xml", []],
  ])("%s", (_label, fixture, expected) => {
    expect(summarize(auditFixture(fixture))).toEqual(expected);
  });
});

describe("CR001 — IBSCBS indevido: finalidade, regime e data", () => {
  it.each<[string, Partial<NfeOptions>, readonly string[]]>([
    // Ajuste: NT 2025.002 v1.60, publicada em 04/12/2026
    ["ajuste em 03/12/2026", { ide: ADJUSTMENT, issuedAt: at("2026-12-03") }, NOTICE],
    ["ajuste em 04/12/2026", { ide: ADJUSTMENT, issuedAt: at("2026-12-04") }, UNDUE],
    ["ajuste sem data", { ide: ADJUSTMENT, issuedAt: null }, ["aviso dhEmi", ...NOTICE]],
    ["ajuste sem CRT", { ide: ADJUSTMENT, emit: "" }, UNDUE],
    // MEI: sempre aviso; o conteúdo do grupo deixa de ser conferido desde a NT 2026.005 v1.00
    ["MEI em 29/10/2026", { emit: MEI, issuedAt: at("2026-10-29") }, NOTICE],
    ["MEI em 30/10/2026", { emit: MEI, issuedAt: at("2026-10-30") }, NOTICE],
    ["MEI em 01/01/2027", { emit: MEI, issuedAt: at("2027-01-01") }, NOTICE],
    ["MEI em 01/03/2027", { emit: MEI, issuedAt: at("2027-03-01") }, NOTICE],
    ["MEI sem data", { emit: MEI, issuedAt: null }, ["aviso dhEmi", ...NOTICE]],
    ["MEI com data impossível", { emit: MEI, issuedAt: at("2026-12-32") }, ["aviso dhEmi", ...NOTICE]],
    // Devolução e retorno por recusa espelham a nota de fornecimento (NT 2026.005, item 2.4)
    ["MEI, devolução", { emit: MEI, ide: "<finNFe>4</finNFe>" }, NOTICE],
    ["MEI, crédito 03", { emit: MEI, ide: "<finNFe>5</finNFe><tpNFCredito>03</tpNFCredito>" }, NOTICE],
    ["MEI, crédito 06", { emit: MEI, ide: "<finNFe>5</finNFe><tpNFCredito>06</tpNFCredito>" }, NOTICE],
    ["MEI, débito 09", { emit: MEI, ide: "<finNFe>6</finNFe><tpNFDebito>09</tpNFDebito>" }, NOTICE],
    ["MEI, crédito 01", { emit: MEI, ide: "<finNFe>5</finNFe><tpNFCredito>01</tpNFCredito>" }, NOTICE],
    ["MEI, complementar", { emit: MEI, ide: "<finNFe>2</finNFe>" }, NOTICE],
    // Sem a finalidade, não dá para descartar devolução ou retorno por recusa
    ["MEI sem finNFe", { emit: MEI, ide: "" }, NOTICE],
    ["MEI com finNFe inválido", { emit: MEI, ide: "<finNFe>9</finNFe>" }, NOTICE],
    ["MEI com tpNFCredito inválido", { emit: MEI, ide: "<finNFe>5</finNFe><tpNFCredito>99</tpNFCredito>" }, NOTICE],
    // Ajuste de MEI: erro pela regra do ajuste, e só desde a publicação dela
    ["ajuste de MEI", { emit: MEI, ide: ADJUSTMENT }, UNDUE],
    ["ajuste de MEI em 15/11/2026", { emit: MEI, ide: ADJUSTMENT, issuedAt: at("2026-11-15") }, NOTICE],
    ["ajuste de MEI em 01/10/2026", { emit: MEI, ide: ADJUSTMENT, issuedAt: at("2026-10-01") }, NOTICE],
    // Controles
    ["regime normal", {}, []],
    ["Simples Nacional (CRT=1)", { emit: "<CRT>1</CRT>" }, []],
  ])("%s", (_label, options, expected) => {
    expect(summarize(audit(options))).toEqual(expected);
  });
});

describe("CR001 — IBSCBS indevido não se repete em outros achados", () => {
  it.each<[string, Partial<NfeOptions>]>([
    ["grupo que o CST não admite (#33)", { cst: "410", cClassTrib: "410001" }],
    ["grupo não admitido pelo cClassTrib (#33)", { inner: buildGIbsCbs({ extra: "<gTribRegular/>" }) }],
    ["gIBSCBS ausente", { inner: "" }],
    ["gIBSCBSMono ausente em 2027", { cst: "620", cClassTrib: "620001", inner: "", issuedAt: at("2027-01-15") }],
    ["CST e cClassTrib inexistentes", { cst: "999", cClassTrib: "999999" }],
    ["valores de IBS e CBS errados", { inner: buildGIbsCbs({ ibsUfValue: "5.00", cbsValue: "1.00" }) }],
    ["alíquota nominal errada", { inner: buildGIbsCbs({ cbsRate: "0.0100", cbsValue: "0.10" }) }],
    ["tag desconhecida no item", { inner: `${buildGIbsCbs()}<gOutro/>` }],
    ["IBSCBSTot ausente", { total: "" }],
    ["IBSCBSTot divergente", { total: DEFAULT_TOTAL.replace("<vCBS>9.00", "<vCBS>8.00") }],
    ["IBSCBSTot com tag desconhecida", { total: "<IBSCBSTot><gOutro/></IBSCBSTot>" }],
  ])("%s", (_label, options) => {
    expect(summarize(audit({ ...options, emit: MEI }))).toEqual(NOTICE);
    expect(summarize(audit({ ...options, ide: ADJUSTMENT }))).toEqual(UNDUE);
  });

  it.each([
    ["ajuste", "ide", ADJUSTMENT, UNDUE],
    ["MEI", "emit", MEI, NOTICE],
  ] as const)("aponta uma vez por item e ignora o item sem o grupo: %s", (_label, key, tag, expected) => {
    const item = /<det nItem="1">.*<\/det>/;
    const xml = buildNfe({ cst: "000", cClassTrib: "000001", inner: buildGIbsCbs(), total: DEFAULT_TOTAL, [key]: tag });
    const det = item.exec(xml)![0];
    const second = det.replace('nItem="1"', 'nItem="2"').replace(/<IBSCBS>.*<\/IBSCBS>/, "");
    const third = det.replace('nItem="1"', 'nItem="3"');
    const result = auditNfeXml(xml.replace(det, `${det}${second}${third}`));
    const items = [...result.findings, ...result.notices].map(({ itemNumber }) => itemNumber);
    expect(items).toEqual([1, 3]);
    expect(summarize(result)).toEqual([...expected, ...expected]);
  });

  it("mantém a conferência do total quando nenhum item tem o grupo", () => {
    const xml = buildNfe({ cst: "000", cClassTrib: "000001", total: DEFAULT_TOTAL, ide: ADJUSTMENT });
    const result = auditNfeXml(xml.replace(/<IBSCBS>.*<\/IBSCBS>/, ""));
    expect(new Set(result.findings.map((finding) => finding.ruleCode))).toEqual(new Set(["CR006"]));
  });

  it("mantém as demais conferências quando a proibição é só um aviso", () => {
    const result = audit({
      emit: MEI,
      ide: "<finNFe>4</finNFe>",
      inner: buildGIbsCbs({ cbsValue: "1.00" }),
    });
    expect(result.findings.map((finding) => finding.ruleCode)).toEqual(["CR004", "CR006"]);
    expect(result.notices.map((notice) => notice.group)).toEqual(["IBSCBS"]);
  });
});

describe("CR001 — IBSCBS indevido: mensagem e fundamentação", () => {
  it("ajuste: é aviso, porque só a NT o prevê e a rejeição 1307 ainda não está ativa", () => {
    const { findings, summary } = audit({ ide: ADJUSTMENT });
    const [finding] = findings;
    expect(summary).toMatchObject({ errorCount: 0, warningCount: 1, isValid: true });
    expect(finding).toMatchObject({
      severity: "warning",
      itemNumber: 1,
      expected: "Grupo <IBSCBS> não informado",
      found: "informado",
    });
    expect(finding?.message).not.toContain("Contraria a legislação");
    expect(finding?.message).toContain("É aviso, e não erro");
    expect(finding?.message).toContain("UB12-05");
    expect(finding?.message).toContain("rejeição 1307 ainda não está ativa em produção");
    expect(finding?.message).not.toContain("Seria rejeitada hoje");
    expect(finding?.message).not.toContain("MEI");
  });

  it("MEI: aviso sem rejeição, que só cita a dispensa do CGSN desde 01/01/2027", () => {
    const noticeAt = (date: string) => audit({ emit: MEI, issuedAt: at(date) }).notices[0];
    for (const date of ["2026-12-31", "2027-01-01"]) {
      expect(noticeAt(date)?.message).toContain("NT 2026.005 (item 2.3)");
      expect(noticeAt(date)?.message).toContain("não preveem rejeição");
      expect(noticeAt(date)?.message).toContain("O conteúdo do grupo não foi conferido");
      expect(noticeAt(date)?.message).not.toMatch(/1307|Contraria a legislação|Seria rejeitada/);
      expect(noticeAt(date)?.action).not.toMatch(/retire|corrija/i);
    }
    expect(noticeAt("2026-12-31")?.message).not.toContain("art. 106");
    expect(noticeAt("2027-01-01")?.message).toContain("art. 106, § 1º, V");
  });

  it("ajuste de MEI: só o motivo do ajuste; em 15/11/2026, aviso do MEI", () => {
    const auditAt = (date: string) => audit({ emit: MEI, ide: ADJUSTMENT, issuedAt: at(date) });
    const [finding] = auditAt("2026-12-15").findings;
    expect(finding?.message).toMatch(/UB12-05.*1307/);
    expect(finding?.message).not.toContain("MEI");
    expect(JSON.stringify(finding?.legalBasis)).not.toContain("MEI");
    expect(auditAt("2026-11-15").notices[0]?.message).toContain("NT 2026.005");
    expect(auditAt("2026-11-15").notices[0]?.message).not.toContain("UB12-05");
  });

  it("a partir de 26/04/2027, explica a contradição da NT sem afirmar que há rejeição", () => {
    const messageAt = (date: string) =>
      audit({ ide: ADJUSTMENT, issuedAt: at(date) }).findings[0]?.message;
    expect(messageAt("2027-04-25")).toContain("ainda não está ativa em produção");
    const after = messageAt("2027-04-26");
    expect(after).toContain("26/04/2027");
    expect(after).toContain("implementação futura para produção");
    expect(after).not.toContain("ainda não está ativa");
    expect(after).not.toContain("Seria rejeitada");
  });

  it("avisa que o conteúdo não foi conferido e que IBSCBSTot também sai", () => {
    const [finding] = audit({ ide: ADJUSTMENT }).findings;
    expect(finding?.message).toContain("O conteúdo do grupo não foi conferido");
    expect(finding?.action).toContain("IBSCBSTot");
    expect(finding?.action).toContain("1118");
  });

  it("cita o art. 60 e a regra do ajuste", () => {
    const adjustment = audit({ ide: ADJUSTMENT }).findings[0]?.legalBasis;
    expect(adjustment?.articles.join(" ")).toContain("art. 60");
    expect(adjustment?.technicalNote).toContain("UB12-05");
    expect(adjustment?.technicalNote).not.toContain("2026.005");
  });

  it("o aviso diz por que não é erro", () => {
    const noticeOf = (options: Partial<NfeOptions>) =>
      audit(options).notices.find((notice) => notice.group === "IBSCBS")?.message;
    expect(noticeOf({ ide: ADJUSTMENT, issuedAt: at("2026-12-03") })).toContain("04/12/2026");
    expect(noticeOf({ emit: MEI, issuedAt: at("2026-10-29") })).toContain("30/10/2026");
    expect(noticeOf({ emit: MEI, ide: "<finNFe>4</finNFe>" })).toContain("item 2.4");
    expect(noticeOf({ emit: MEI, ide: "" })).toContain("finNFe");
    expect(noticeOf({ ide: ADJUSTMENT, issuedAt: null })).toContain("data de emissão");
  });
});
