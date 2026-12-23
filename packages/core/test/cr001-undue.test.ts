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
    ["MEI com IBSCBS", "nfe-cr001-mei-com-ibscbs.xml", UNDUE],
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
    // MEI: NT 2026.005 v1.00, publicada em 30/10/2026
    ["MEI em 29/10/2026", { emit: MEI, issuedAt: at("2026-10-29") }, NOTICE],
    ["MEI em 30/10/2026", { emit: MEI, issuedAt: at("2026-10-30") }, UNDUE],
    ["MEI sem data", { emit: MEI, issuedAt: null }, ["aviso dhEmi", ...NOTICE]],
    ["MEI com data impossível", { emit: MEI, issuedAt: at("2026-12-32") }, ["aviso dhEmi", ...NOTICE]],
    // Devolução e retorno por recusa espelham a nota de fornecimento (NT 2026.005, item 2.4)
    ["MEI, devolução", { emit: MEI, ide: "<finNFe>4</finNFe>" }, NOTICE],
    ["MEI, crédito 03", { emit: MEI, ide: "<finNFe>5</finNFe><tpNFCredito>03</tpNFCredito>" }, NOTICE],
    ["MEI, crédito 06", { emit: MEI, ide: "<finNFe>5</finNFe><tpNFCredito>06</tpNFCredito>" }, NOTICE],
    ["MEI, débito 09", { emit: MEI, ide: "<finNFe>6</finNFe><tpNFDebito>09</tpNFDebito>" }, NOTICE],
    ["MEI, crédito 01", { emit: MEI, ide: "<finNFe>5</finNFe><tpNFCredito>01</tpNFCredito>" }, UNDUE],
    ["MEI, complementar", { emit: MEI, ide: "<finNFe>2</finNFe>" }, UNDUE],
    // Sem a finalidade, não dá para descartar devolução ou retorno por recusa
    ["MEI sem finNFe", { emit: MEI, ide: "" }, NOTICE],
    ["MEI com finNFe inválido", { emit: MEI, ide: "<finNFe>9</finNFe>" }, NOTICE],
    ["MEI com tpNFCredito inválido", { emit: MEI, ide: "<finNFe>5</finNFe><tpNFCredito>99</tpNFCredito>" }, NOTICE],
    // Ajuste e MEI na mesma nota: um achado só; basta uma das proibições estar publicada
    ["ajuste de MEI", { emit: MEI, ide: ADJUSTMENT }, UNDUE],
    ["ajuste de MEI em 15/11/2026", { emit: MEI, ide: ADJUSTMENT, issuedAt: at("2026-11-15") }, UNDUE],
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
    expect(summarize(audit({ ...options, emit: MEI }))).toEqual(UNDUE);
    expect(summarize(audit({ ...options, ide: ADJUSTMENT }))).toEqual(UNDUE);
  });

  it("aponta um achado por item e ignora o item sem o grupo", () => {
    const item = /<det nItem="1">.*<\/det>/;
    const xml = buildNfe({ cst: "000", cClassTrib: "000001", inner: buildGIbsCbs(), total: DEFAULT_TOTAL, emit: MEI });
    const det = item.exec(xml)![0];
    const second = det.replace('nItem="1"', 'nItem="2"').replace(/<IBSCBS>.*<\/IBSCBS>/, "");
    const third = det.replace('nItem="1"', 'nItem="3"');
    const result = auditNfeXml(xml.replace(det, `${det}${second}${third}`));
    expect(result.findings.map((finding) => finding.itemNumber)).toEqual([1, 3]);
    expect(summarize(result)).toEqual([...UNDUE, ...UNDUE]);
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
  it("ajuste: contraria a legislação, e a rejeição 1307 ainda não está ativa", () => {
    const [finding] = audit({ ide: ADJUSTMENT }).findings;
    expect(finding).toMatchObject({
      severity: "error",
      itemNumber: 1,
      expected: "Grupo <IBSCBS> não informado",
      found: "informado",
    });
    expect(finding?.message).toContain("Contraria a legislação");
    expect(finding?.message).toContain("UB12-05");
    expect(finding?.message).toContain("rejeição 1307 ainda não está ativa em produção");
    expect(finding?.message).not.toContain("Seria rejeitada hoje");
    expect(finding?.message).not.toContain("MEI");
  });

  it("MEI: contraria a legislação, sem rejeição prevista", () => {
    const [finding] = audit({ emit: MEI }).findings;
    expect(finding?.message).toContain("Contraria a legislação");
    expect(finding?.message).toContain("NT 2026.005");
    expect(finding?.message).toContain("não preveem rejeição");
    expect(finding?.message).not.toContain("1307");
    expect(finding?.message).not.toContain("Seria rejeitada hoje");
  });

  it("ajuste de MEI cita os dois motivos; em 15/11/2026, só o do MEI", () => {
    const messageAt = (date: string) =>
      audit({ emit: MEI, ide: ADJUSTMENT, issuedAt: at(date) }).findings[0]?.message;
    expect(messageAt("2026-12-15")).toMatch(/UB12-05.*1307.*NT 2026\.005/);
    expect(messageAt("2026-11-15")).toContain("NT 2026.005");
    expect(messageAt("2026-11-15")).not.toContain("UB12-05");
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
    for (const options of [{ ide: ADJUSTMENT }, { emit: MEI }]) {
      const [finding] = audit(options).findings;
      expect(finding?.message).toContain("O conteúdo do grupo não foi conferido");
      expect(finding?.action).toContain("IBSCBSTot");
      expect(finding?.action).toContain("1118");
    }
  });

  it("cita o art. 60 e, só para o MEI, o art. 41, § 2º", () => {
    const basisOf = (options: Partial<NfeOptions>) => audit(options).findings[0]?.legalBasis;
    const adjustment = basisOf({ ide: ADJUSTMENT });
    expect(adjustment?.articles.join(" ")).toContain("art. 60");
    expect(adjustment?.articles.join(" ")).not.toContain("art. 41");
    expect(adjustment?.technicalNote).toContain("UB12-05");
    expect(adjustment?.technicalNote).not.toContain("2026.005");

    const mei = basisOf({ emit: MEI });
    expect(mei?.articles.join(" ")).toContain("art. 41, § 2º");
    expect(mei?.technicalNote).toContain("NT 2026.005 v1.01, item 2.3");
    expect(mei?.technicalNote).not.toContain("UB12-05");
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
