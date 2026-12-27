import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { auditNfeXml, getNoticeKind } from "../src/index.js";
import type { AuditResult } from "../src/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURES_DIR = path.resolve(__dirname, "../../../fixtures");

function loadFixture(filename: string): string {
  return fs.readFileSync(path.join(FIXTURES_DIR, filename), "utf8");
}

interface Overrides {
  readonly issuedAt?: string;
  /** Conteúdo novo da tag, ou null para removê-la do XML. */
  readonly tags?: Readonly<Record<string, string | null>>;
  /** Tags extras em <ide>. */
  readonly ide?: string;
  /** Tags extras em <emit>. */
  readonly emit?: string;
  /** Tags extras em <prod>. */
  readonly prod?: string;
}

function replaceOnce(xml: string, search: string | RegExp, replacement: string): string {
  if (xml.search(search) === -1) {
    throw new Error(`Trecho não encontrado na fixture: ${String(search)}`);
  }
  return xml.replace(search, replacement);
}

function applyOverrides(xml: string, overrides: Overrides): string {
  let output = xml;
  if (overrides.issuedAt !== undefined) {
    output = replaceOnce(output, /<dhEmi>\d{4}-\d{2}-\d{2}/, `<dhEmi>${overrides.issuedAt}`);
  }
  for (const [tag, value] of Object.entries(overrides.tags ?? {})) {
    output = replaceOnce(
      output,
      new RegExp(`<${tag}>[^<]*</${tag}>`),
      value === null ? "" : `<${tag}>${value}</${tag}> `,
    );
  }
  for (const parent of ["ide", "emit", "prod"] as const) {
    const extra = overrides[parent];
    if (extra !== undefined) {
      output = replaceOnce(output, `</${parent}>`, `${extra}</${parent}>`);
    }
  }
  return output;
}

type Outcome = "ok" | "NOT_CHECKED" | "error";

function outcomeOf(result: AuditResult): Outcome {
  if (result.findings.some((finding) => finding.ruleCode === "CR001")) {
    return "error";
  }
  return result.notices.length > 0 ? "NOT_CHECKED" : "ok";
}

/** Regime normal, finNFe=1, CFOP 5102, sem IBSCBS. */
function auditMissingIbsCbs(overrides: Overrides = {}): AuditResult {
  return auditNfeXml(applyOverrides(loadFixture("nfe-cr001-sem-ibscbs.xml"), overrides));
}

/** Regime normal, finNFe=1, CST 000 sem gIBSCBS. */
function auditMissingGIbsCbs(overrides: Overrides = {}): AuditResult {
  return auditNfeXml(
    applyOverrides(loadFixture("nfe-nao-tributada-valida.xml"), {
      ...overrides,
      tags: { CST: "000", cClassTrib: "000001", ...overrides.tags },
    }),
  );
}

describe("CR001 — cenários da issue #31 com fixtures sintéticas", () => {
  it.each([
    ["ajuste (finNFe=3)", "nfe-cr001-ajuste-sem-ibscbs.xml"],
    ["Simples Nacional em 2026", "nfe-cr001-simples-2026-sem-ibscbs.xml"],
    ["emissão anterior à obrigatoriedade", "nfe-cr001-emissao-2025-sem-ibscbs.xml"],
  ])("%s: dispensa certa, sem achado nem aviso", (_label, fixture) => {
    const result = auditNfeXml(loadFixture(fixture));
    expect(result.findings).toEqual([]);
    expect(result.notices).toEqual([]);
  });

  it.each([
    ["devolução CST 000", "nfe-cr001-devolucao-sem-gibscbs.xml", "gIBSCBS"],

    ["combustível em 2026", "nfe-cr001-combustivel-sem-ibscbs.xml", "IBSCBS"],
    ["importação em 2026", "nfe-cr001-importacao-sem-ibscbs.xml", "IBSCBS"],
    ["produtor rural com CPF", "nfe-cr001-produtor-rural-cpf-sem-ibscbs.xml", "IBSCBS"],
  ])("%s: sem erro, com aviso NOT_CHECKED", (_label, fixture, group) => {
    const result = auditNfeXml(loadFixture(fixture));
    expect(result.findings).toEqual([]);
    expect(result.notices).toHaveLength(1);
    expect(result.notices[0]).toMatchObject({ code: "NOT_CHECKED", itemNumber: 1, group });
  });
});

describe("CR001 — grupo IBSCBS ausente: finalidade, regime e data", () => {
  it.each<[string, Overrides, Outcome]>([
    // Datas-limite do regime normal
    ["CRT=3 em 31/12/2025", { issuedAt: "2025-12-31" }, "ok"],
    ["CRT=3 em 01/01/2026", { issuedAt: "2026-01-01" }, "NOT_CHECKED"],
    ["CRT=3 em 02/08/2026", { issuedAt: "2026-08-02" }, "NOT_CHECKED"],
    ["CRT=3 em 03/08/2026", { issuedAt: "2026-08-03" }, "error"],
    ["CRT=3 em 2027", {}, "error"],
    // Datas-limite do Simples Nacional
    ["CRT=1 em 28/02/2027", { issuedAt: "2027-02-28", tags: { CRT: "1" } }, "ok"],
    ["CRT=1 em 01/03/2027", { issuedAt: "2027-03-01", tags: { CRT: "1" } }, "error"],
    ["CRT=2 em 28/02/2027", { issuedAt: "2027-02-28", tags: { CRT: "2" } }, "ok"],
    ["CRT=2 em 01/03/2027", { issuedAt: "2027-03-01", tags: { CRT: "2" } }, "error"],
    ["MEI (CRT=4) em 2027", { issuedAt: "2027-06-01", tags: { CRT: "4" } }, "ok"],
    // Opção pendente pelo Simples segue o regime regular (NT 2026.005, item 2.1)
    [
      "CRT=3 com opção pendente em 28/02/2027",
      { issuedAt: "2027-02-28", emit: "<tpRegimeIBSCBS>2</tpRegimeIBSCBS>" },
      "error",
    ],
    // Finalidade
    ["ajuste em 2027", { tags: { finNFe: "3" } }, "ok"],
    ["complementar", { tags: { finNFe: "2" } }, "NOT_CHECKED"],
    ["devolução", { tags: { finNFe: "4" } }, "NOT_CHECKED"],
    [
      "crédito 03 (recusa total)",
      { tags: { finNFe: "5" }, ide: "<tpNFCredito>03</tpNFCredito>" },
      "NOT_CHECKED",
    ],
    [
      "crédito 06 (recusa parcial)",
      { tags: { finNFe: "5" }, ide: "<tpNFCredito>06</tpNFCredito>" },
      "NOT_CHECKED",
    ],
    ["crédito 01", { tags: { finNFe: "5" }, ide: "<tpNFCredito>01</tpNFCredito>" }, "error"],
    [
      "débito 09 (recusa parcial)",
      { tags: { finNFe: "6" }, ide: "<tpNFDebito>09</tpNFDebito>" },
      "NOT_CHECKED",
    ],
    ["débito 07", { tags: { finNFe: "6" }, ide: "<tpNFDebito>07</tpNFDebito>" }, "error"],
    // Dados ausentes ou inválidos
    ["sem CRT", { tags: { CRT: null } }, "NOT_CHECKED"],
    ["CRT fora do domínio", { tags: { CRT: "9" } }, "NOT_CHECKED"],
    ["sem finNFe", { tags: { finNFe: null } }, "NOT_CHECKED"],
    ["finNFe fora do domínio", { tags: { finNFe: "7" } }, "NOT_CHECKED"],
    ["sem dhEmi", { tags: { dhEmi: null } }, "NOT_CHECKED"],
    ["data impossível", { issuedAt: "2027-02-30" }, "NOT_CHECKED"],
    ["tpNFCredito fora do domínio", { ide: "<tpNFCredito>99</tpNFCredito>" }, "NOT_CHECKED"],
    ["tpNFDebito fora do domínio", { ide: "<tpNFDebito>99</tpNFDebito>" }, "NOT_CHECKED"],
    ["tpRegimeIBSCBS inválido", { emit: "<tpRegimeIBSCBS>9</tpRegimeIBSCBS>" }, "NOT_CHECKED"],
    // Importação: dúvida até 28/02/2027 (Ato Conjunto nº 4/2026 e acordo nas ADIs 8.053 e 8.071)
    ["CFOP 3102 em 31/12/2026", { issuedAt: "2026-12-31", tags: { CFOP: "3102" } }, "NOT_CHECKED"],
    ["CFOP 3102 em 01/01/2027", { issuedAt: "2027-01-01", tags: { CFOP: "3102" } }, "NOT_CHECKED"],
    ["CFOP 3102 em 28/02/2027", { issuedAt: "2027-02-28", tags: { CFOP: "3102" } }, "NOT_CHECKED"],
    ["CFOP 3102 em 01/03/2027", { issuedAt: "2027-03-01", tags: { CFOP: "3102" } }, "error"],
    ["sem CFOP em 2026", { issuedAt: "2026-10-15", tags: { CFOP: null } }, "NOT_CHECKED"],
    ["sem CFOP em 28/02/2027", { issuedAt: "2027-02-28", tags: { CFOP: null } }, "NOT_CHECKED"],
    ["sem CFOP em 01/03/2027", { issuedAt: "2027-03-01", tags: { CFOP: null } }, "error"],
    // Combustível: a tabela oficial de monofásicos não está em packages/dados
    [
      "cProdANP em 2027",
      { prod: "<comb><cProdANP>000000000</cProdANP></comb>" },
      "NOT_CHECKED",
    ],
  ])("%s", (_label, overrides, expected) => {
    expect(outcomeOf(auditMissingIbsCbs(overrides))).toBe(expected);
  });

  it("diz que contraria a legislação, mas que a rejeição 1115 ainda não vale em produção", () => {
    const [finding] = auditMissingIbsCbs().findings;
    expect(finding?.message).toContain("Contraria a legislação");
    expect(finding?.message).toContain("1115");
    expect(finding?.message).toContain("ainda não está ativa em produção");
    expect(finding?.message).not.toContain("Seria rejeitada hoje");
  });

  it("ressalva o não contribuinte do ICMS só entre 03/08 e 30/11/2026", () => {
    const messageAt = (issuedAt: string) => auditMissingIbsCbs({ issuedAt }).findings[0]?.message;
    expect(messageAt("2026-08-03")).toContain("não é contribuinte do ICMS");
    expect(messageAt("2026-11-30")).toContain("01/12/2026");
    expect(messageAt("2026-12-01")).not.toContain("não é contribuinte do ICMS");
  });

  it("cita o prazo de 60 dias do art. 348, § 3º, só em notas de 2026", () => {
    const articlesAt = (issuedAt: string) =>
      auditMissingIbsCbs({ issuedAt }).findings[0]?.legalBasis.articles.join(" ");
    expect(articlesAt("2026-10-15")).toContain("art. 348, §§ 3º e 4º");
    expect(articlesAt("2026-10-15")).toContain("60 dias");
    expect(articlesAt("2027-01-15")).not.toContain("art. 348");
  });
});

describe("CR001 — subgrupo gIBSCBS ausente com CST que exige tributação", () => {
  it.each<[string, Overrides, Outcome]>([
    ["CRT=3, finNFe=1", {}, "error"],
    ["CRT=3 em 2026, antes da obrigatoriedade", { issuedAt: "2026-03-10" }, "error"],
    ["CRT=2 em 2027", { tags: { CRT: "2" } }, "error"],
    ["CRT=1 sem tpRegimeIBSCBS", { tags: { CRT: "1" } }, "NOT_CHECKED"],
    [
      "CRT=1 com regime regular",
      { tags: { CRT: "1" }, emit: "<tpRegimeIBSCBS>1</tpRegimeIBSCBS>" },
      "error",
    ],
    ["CRT=3 com opção pendente", { emit: "<tpRegimeIBSCBS>2</tpRegimeIBSCBS>" }, "error"],
    ["devolução", { tags: { finNFe: "4" } }, "NOT_CHECKED"],
    ["complementar", { tags: { finNFe: "2" } }, "error"],
    ["crédito 03", { tags: { finNFe: "5" }, ide: "<tpNFCredito>03</tpNFCredito>" }, "NOT_CHECKED"],
    ["crédito 06", { tags: { finNFe: "5" }, ide: "<tpNFCredito>06</tpNFCredito>" }, "NOT_CHECKED"],
    ["crédito 01", { tags: { finNFe: "5" }, ide: "<tpNFCredito>01</tpNFCredito>" }, "error"],
    ["débito 07", { tags: { finNFe: "6" }, ide: "<tpNFDebito>07</tpNFDebito>" }, "NOT_CHECKED"],
    ["débito 09", { tags: { finNFe: "6" }, ide: "<tpNFDebito>09</tpNFDebito>" }, "NOT_CHECKED"],
    ["débito 01", { tags: { finNFe: "6" }, ide: "<tpNFDebito>01</tpNFDebito>" }, "error"],
    ["emissão em 2025", { issuedAt: "2025-12-31" }, "NOT_CHECKED"],
    ["sem CRT", { tags: { CRT: null } }, "NOT_CHECKED"],
    ["sem finNFe", { tags: { finNFe: null } }, "NOT_CHECKED"],
    ["sem dhEmi", { tags: { dhEmi: null } }, "NOT_CHECKED"],
    ["tpRegimeIBSCBS inválido", { emit: "<tpRegimeIBSCBS>9</tpRegimeIBSCBS>" }, "NOT_CHECKED"],
  ])("%s", (_label, overrides, expected) => {
    const result = auditMissingGIbsCbs(overrides);
    expect(outcomeOf(result)).toBe(expected);
    if (expected === "NOT_CHECKED") {
      // Sem data válida, a nota recebe também o aviso geral de dhEmi.
      const itemNotices = result.notices.filter((notice) => notice.itemNumber !== null);
      expect(itemNotices.map((notice) => notice.group)).toEqual(["gIBSCBS"]);
    }
  });

  it("traz a rejeição 1022, já ativa na emissão", () => {
    const finding = auditMissingGIbsCbs().findings.find((item) => item.ruleCode === "CR001");
    expect(finding?.field).toBe("IBSCBS.gIBSCBS");
    expect(finding?.rejection).toMatchObject({ code: "1022", status: "active" });
    expect(finding?.message).not.toContain("ainda não está ativa em produção");
  });
});

describe("CR001 — emitente pessoa física (decisões E3, E4 e E5)", () => {
  const RURAL_PRODUCER = "nfe-cr001-produtor-rural-cpf-sem-ibscbs.xml";
  const auditRuralProducer = (overrides: Overrides = {}): AuditResult =>
    auditNfeXml(applyOverrides(loadFixture(RURAL_PRODUCER), overrides));
  const auditCompany = (issuedAt: string) => auditMissingIbsCbs({ issuedAt });
  const BEFORE_START = "a obrigação da pessoa física de emitir documento fiscal com IBS e CBS";
  const NANO = "pode ser nanoempreendedor";
  const CAVEAT = "a pessoa física inscrita no CNPJ ainda não estava obrigada";

  it("produtor rural com CPF em 2026: não conferido, com o motivo da data e a fonte", () => {
    const { findings, notices } = auditRuralProducer();
    expect(findings).toEqual([]);
    expect(notices).toHaveLength(1);
    const [notice] = notices;
    expect(getNoticeKind(notice!)).toBe("unchecked");
    expect(notice).toMatchObject({ code: "NOT_CHECKED", itemNumber: 1, group: "IBSCBS" });
    expect(notice?.message).toBe(
      "Item 1: grupo IBSCBS ausente, mas a exigência não foi conferida: o emitente tem CPF, e a obrigação da pessoa física de emitir documento fiscal com IBS e CBS só começa em 01/01/2027 (Decreto nº 12.955/2026, art. 115, § 3º, incluído pelo Decreto nº 13.075/2026, para a CBS; Resolução CGIBS nº 6/2026, art. 617, IV, na redação da Resolução CGIBS nº 13/2026, para o IBS).",
    );
    expect(notice?.message).not.toContain("Contraria a legislação");
  });

  it.each([
    ["2026-01-01", BEFORE_START],
    ["2026-08-02", BEFORE_START],
    ["2026-08-03", BEFORE_START],
    ["2026-12-04", BEFORE_START],
    ["2026-12-31", BEFORE_START],
    ["2027-01-01", NANO],
    ["2027-03-01", NANO],
    ["2029-01-01", NANO],
  ])("com CPF em %s: não conferido, com um só motivo", (issuedAt, reason) => {
    const { findings, notices } = auditRuralProducer({ issuedAt });
    expect(findings).toEqual([]);
    expect(notices).toHaveLength(1);
    expect(notices[0]?.message).toContain(reason);
    expect(notices[0]?.message).not.toContain(reason === NANO ? BEFORE_START : NANO);
  });

  it("com CPF, a dispensa certa e o dado inválido continuam decidindo antes", () => {
    expect(outcomeOf(auditRuralProducer({ issuedAt: "2025-12-31" }))).toBe("ok");
    expect(outcomeOf(auditRuralProducer({ tags: { finNFe: "3" } }))).toBe("ok");
    expect(auditRuralProducer({ tags: { dhEmi: null } }).notices.at(-1)?.message).toContain("dhEmi");
    expect(auditRuralProducer({ tags: { CRT: null } }).notices[0]?.message).toContain("CRT");
  });

  it("grupo informado por emitente com CPF continua conferido", () => {
    const wrong = applyOverrides(loadFixture("nfe-cr004-cbs-divergente.xml"), {});
    const withCpf = replaceOnce(wrong, /<CNPJ>\d{14}<\/CNPJ>/, "<CPF>00000000191</CPF>");
    expect(auditNfeXml(withCpf).findings).toEqual(auditNfeXml(wrong).findings);
    expect(auditNfeXml(withCpf).findings.length).toBeGreaterThan(0);
  });

  it.each(["2026-08-03", "2026-11-30", "2026-12-01", "2026-12-31"])(
    "com CNPJ em %s: continua erro, com a ressalva e a fonte da pessoa física",
    (issuedAt) => {
      const [finding, ...others] = auditCompany(issuedAt).findings;
      expect(others).toEqual([]);
      expect(finding).toMatchObject({ ruleCode: "CR001", severity: "error", field: "IBSCBS" });
      expect(finding?.message).toContain("Contraria a legislação");
      expect(finding?.message).toContain(CAVEAT);
      const articles = finding?.legalBasis.articles.join(" ");
      expect(articles).toContain("Decreto nº 12.955/2026, art. 115, § 3º");
      expect(articles).toContain("Resolução CGIBS nº 6/2026, art. 617, IV");
    },
  );

  it("com CNPJ desde 01/01/2027: erro sem a ressalva", () => {
    const [finding] = auditCompany("2027-01-01").findings;
    expect(finding?.severity).toBe("error");
    expect(finding?.message).not.toContain("pessoa física");
    expect(finding?.legalBasis.articles.join(" ")).not.toContain("Decreto");
  });

  it("sem CNPJ nem CPF válido, a mensagem não muda", () => {
    const xml = applyOverrides(loadFixture("nfe-cr001-sem-ibscbs.xml"), {
      issuedAt: "2026-12-15",
      tags: { CNPJ: null },
    });
    const [finding] = auditNfeXml(xml).findings;
    expect(finding?.severity).toBe("error");
    expect(finding?.message).not.toContain("pessoa física");
  });
});
