import { describe, expect, it } from "vitest";
import { getAllClassTribs } from "@audita-reforma/dados";
import { auditNfeXml } from "../src/index.js";
import type { AuditResult } from "../src/index.js";
import { buildGIbsCbs, buildGTribSn, buildNfe, buildSimplesTotal } from "./nfe-builder.js";

const at = (date: string): string => `${date}T12:00:00-03:00`;
const PURE = "<CRT>1</CRT>";
const EXCESS = "<CRT>2</CRT>";
const HYBRID = "<CRT>1</CRT><tpRegimeIBSCBS>1</tpRegimeIBSCBS>";
const PENDING = "<CRT>3</CRT><tpRegimeIBSCBS>2</tpRegimeIBSCBS>";
const PENDING_HYBRID = "<CRT>3</CRT><tpRegimeIBSCBS>4</tpRegimeIBSCBS>";
const REGULAR = "<CRT>3</CRT>";
const MEI = "<CRT>4</CRT>";

/** Códigos com tpRBSN 9 que a tabela admite na NF-e, sem os monofásicos em conflito. */
const INCOMPATIBLE = ["200054", "410005", "410006", "410007", "410012", "410023", "410025", "410035"];
const CONFLICTING = ["620001", "620002", "620003", "620004", "620005"];

function audit(code: string, emit: string, date: string, ide = "<finNFe>1</finNFe>"): AuditResult {
  return auditNfeXml(
    buildNfe({
      cst: code.slice(0, 3),
      cClassTrib: code,
      emit,
      ide,
      issuedAt: at(date),
      prod: "<cAtivSN>01</cAtivSN>",
      inner: buildGTribSn(),
      total: `<IBSCBSTot>${buildSimplesTotal()}</IBSCBSTot>`,
    }),
  );
}

const codeNotices = ({ notices }: AuditResult): readonly string[] =>
  notices.filter(({ group }) => group === "cClassTrib").map(({ message }) => message);
/** Resultado do código do item, que recebe no máximo um aviso. */
function outcome(result: AuditResult): string {
  const [message, ...others] = codeNotices(result);
  expect(others).toEqual([]);
  if (message === undefined) {
    return "nada";
  }
  if (message.includes("as fontes oficiais divergem")) {
    return "conflito";
  }
  return message.includes("não conferido") ? "não conferido" : "incompatível";
}

describe("Simples Nacional — cClassTrib incompatível (tpRBSN 9)", () => {
  it("a tabela versionada tem 33 códigos: 8 conferidos, 5 em conflito e 20 fora da NF-e", () => {
    const codes = getAllClassTribs().filter((entry) => entry.simplesNacionalGrossRevenueType === 9);
    expect(codes).toHaveLength(33);
    expect(codes.filter(({ documents }) => documents.nfe).map(({ code }) => code)).toEqual([
      ...INCOMPATIBLE,
      ...CONFLICTING,
    ]);
  });

  it.each(INCOMPATIBLE)("%s: aviso desde 01/03/2027, e não conferido em janeiro e fevereiro", (code) => {
    const days = ["2026-12-31", "2027-01-01", "2027-02-28", "2027-03-01"];
    expect(days.map((day) => outcome(audit(code, PURE, day)))).toEqual([
      "nada",
      "não conferido",
      "não conferido",
      "incompatível",
    ]);
    expect(codeNotices(audit(code, PURE, "2027-02-28"))[0]).not.toContain("incompatível");
    // O 200054 também exige gEstornoCred, ausente aqui: esse erro é da tabela, e não do Simples.
    const fields = audit(code, PURE, "2027-03-01").findings.map(({ field }) => field);
    expect(fields).toEqual(code === "200054" ? ["IBSCBS.gEstornoCred"] : []);
  });

  it.each(CONFLICTING)("%s: exclusão visível na nota, sem afirmar incompatibilidade", (code) => {
    expect(outcome(audit(code, PURE, "2026-12-31"))).toBe("nada");
    for (const day of ["2027-01-01", "2027-02-28", "2027-03-01"]) {
      expect(outcome(audit(code, PURE, day))).toBe("conflito");
    }
  });

  it.each([
    ["puro", PURE, "não conferido", "incompatível"],
    ["excesso de sublimite", EXCESS, "não conferido", "incompatível"],
    ["híbrido", HYBRID, "não conferido", "incompatível"],
    ["pendente com gTribSN", PENDING, "não conferido", "incompatível"],
    ["pendente com regime regular", PENDING_HYBRID, "nada", "nada"],
    ["regime normal", REGULAR, "nada", "nada"],
    ["MEI", MEI, "nada", "nada"],
  ])("%s", (_label, emit, february, march) => {
    expect(outcome(audit("410006", emit, "2027-02-28"))).toBe(february);
    expect(outcome(audit("410006", emit, "2027-03-01"))).toBe(march);
  });

  it("em janeiro e fevereiro, só cita o adiamento para quem não tem regime regular", () => {
    const messageOf = (emit: string) => codeNotices(audit("410006", emit, "2027-02-28"))[0];
    expect(messageOf(PURE)).toContain("só é obrigatória a partir de 01/03/2027");
    expect(messageOf(HYBRID)).toContain("Comunicado Conjunto RFB/CGIBS de 23/12/2026");
    expect(messageOf(HYBRID)).toContain("nenhum ato confirma");
    expect(messageOf(HYBRID)).not.toContain("só é obrigatória a partir de");
  });

  it("o pendente sem gTribSN segue o regime regular", () => {
    const xml = buildNfe({
      cst: "410",
      cClassTrib: "410006",
      emit: PENDING,
      issuedAt: at("2027-03-15"),
      prod: "<cAtivSN>90</cAtivSN>",
    });
    expect(codeNotices(auditNfeXml(xml))).toEqual([]);
  });

  it("código compatível, de outro CST ou fora da NF-e não recebe o aviso", () => {
    expect(outcome(audit("000001", PURE, "2027-03-01"))).toBe("nada");
    const mismatch = buildNfe({
      cst: "000",
      cClassTrib: "410006",
      emit: PURE,
      issuedAt: at("2027-03-15"),
      inner: buildGIbsCbs(),
    });
    expect(codeNotices(auditNfeXml(mismatch))).toEqual([]);
    const outsideNfe = audit("200016", PURE, "2027-03-01");
    expect(outsideNfe.findings.map(({ ruleCode }) => ruleCode)).toContain("CR003");
    expect(outcome(outsideNfe)).toBe("nada");
  });

  it("devolução, complementar e datas em conflito ficam fora", () => {
    for (const ide of [
      "<finNFe>4</finNFe>",
      "<finNFe>2</finNFe>",
      `<dhSaiEnt>${at("2027-02-28")}</dhSaiEnt><finNFe>1</finNFe>`,
    ]) {
      expect(outcome(audit("410006", PURE, "2027-03-01", ide))).toBe("nada");
    }
  });
});
