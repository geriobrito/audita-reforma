import { NBS_LIST_ENTRIES, findNbsList, isNbsInList } from "@audita-reforma/dados";
import { describe, expect, it } from "vitest";
import {
  auditNfseXml,
  buildBatchReport,
  createInvoiceReportFromAudit,
  formatReportAsCsv,
  formatReportAsJson,
  groupByCause,
  splitLegalCitations,
} from "../src/index.js";
import type { AuditFinding } from "../src/index.js";
import { REDUCED_60, buildNfse } from "./nfse-builder.js";
import type { NfseOptions } from "./nfse-builder.js";

const HEALTH: NfseOptions = { ...REDUCED_60, cClassTrib: "200029" };
const SPORTS: NfseOptions = { ...REDUCED_60, cClassTrib: "200041" };
const OUTSIDE = "114011600";
const WRONG_HEALTH: NfseOptions = { ...HEALTH, nbs: OUTSIDE };

const audit = (options: NfseOptions) => auditNfseXml(buildNfse(options));
const nbsFindings = (options: NfseOptions): readonly AuditFinding[] =>
  audit(options).findings.filter(({ ruleCode }) => ruleCode === "CR109");
const toInvoice = (options: NfseOptions) =>
  createInvoiceReportFromAudit("nfse.xml", "nfse.xml", audit(options));

/** NBS da lista, com nove dígitos; o código curto da lei vira o primeiro da posição. */
const listDigits = (classTrib: string): readonly string[] =>
  findNbsList(classTrib, "2026-12-15")!.items.flatMap(({ nbs }) =>
    nbs.map((code) => code.replaceAll(".", "").padEnd(9, "0")),
  );

describe("CR109 — NBS que não combina com o cClassTrib", () => {
  it.each(["1.01", "1.02"] as const)("saúde (200029), leiaute %s", (layout) => {
    const [finding, ...others] = audit({ ...WRONG_HEALTH, layout }).findings;
    expect(others).toEqual([]);
    expect(finding).toMatchObject({
      ruleCode: "CR109",
      severity: "warning",
      itemNumber: null,
      field: "cNBS",
      message:
        'A NBS 1.1401.16.00 da nota não está entre as previstas pela lei para o cClassTrib "200029" (Fornecimento dos serviços de saúde humana). Os dois códigos não combinam, e a nota não mostra qual deles está errado.',
      expected: "NBS relacionada no Anexo III da LC 214/2025",
      found: "NBS 1.1401.16.00",
      action:
        "Confira qual serviço foi prestado e compare com os dois códigos. Se o cClassTrib 200029 estiver certo, corrija a NBS (cNBS) para a do serviço no Anexo III da LC 214/2025. Se a NBS estiver certa, troque o cClassTrib por um que corresponda ao serviço e refaça o IBS e a CBS.",
    });
    expect(finding?.differenceCents).toBeUndefined();
    expect(finding?.legalBasis.articles).toEqual([
      "LC 214/2025, art. 130",
      "LC 214/2025, Anexo III",
    ]);
  });

  it("educação desportiva (200041)", () => {
    const [finding, ...others] = audit({ ...SPORTS, nbs: "122051300" }).findings;
    expect(others).toEqual([]);
    expect(finding).toMatchObject({
      ruleCode: "CR109",
      severity: "warning",
      field: "cNBS",
      message:
        'A NBS 1.2205.13.00 da nota não é a 1.2205.12.00, exigida pela lei para o cClassTrib "200041" (Fornecimento de serviço de educação desportiva). Os dois códigos não combinam, e a nota não mostra qual deles está errado.',
      expected: "NBS 1.2205.12.00",
      found: "NBS 1.2205.13.00",
    });
    expect(finding?.action).toContain("corrija a NBS (cNBS) para 1.2205.12.00.");
    expect(finding?.legalBasis.articles).toEqual(["LC 214/2025, art. 141, I"]);
  });

  it("a base legal abre o artigo e o anexo", () => {
    const urls = (options: NfseOptions) =>
      nbsFindings(options).flatMap(({ legalBasis }) =>
        legalBasis.articles
          .flatMap(splitLegalCitations)
          .flatMap(({ link }) => (link ? [link.url] : [])),
      );
    const law = "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm";
    expect(urls(WRONG_HEALTH)).toEqual([`${law}#art130`, `${law}#anexo3`]);
    expect(urls({ ...SPORTS, nbs: "122051300" })).toEqual([`${law}#art141`]);
  });

  it("par compatível não gera nada", () => {
    expect(listDigits("200029").length).toBeGreaterThan(20);
    for (const nbs of listDigits("200029")) {
      expect(audit({ ...HEALTH, nbs }), nbs).toMatchObject({ findings: [], notices: [] });
    }
    // O Anexo III traz só a posição 1.2302: vale para todos os códigos dela.
    expect(nbsFindings({ ...HEALTH, nbs: "123021100" })).toEqual([]);
    expect(audit({ ...SPORTS, nbs: "122051200" })).toMatchObject({ findings: [], notices: [] });
  });

  it("só na competência de 2026", () => {
    const appears = (competence: string) => nbsFindings({ ...WRONG_HEALTH, competence }).length;
    expect(["2025-12-31", "2026-01-01", "2026-12-31", "2027-01-01"].map(appears)).toEqual([
      0, 1, 1, 0,
    ]);
  });

  it.each<[string, NfseOptions]>([
    ["NBS ausente", { ...HEALTH }],
    ["NBS vazia", { ...HEALTH, nbs: "" }],
    ["NBS com pontos", { ...HEALTH, nbs: "1.1401.16.00" }],
    ["NBS com oito dígitos", { ...HEALTH, nbs: "11401160" }],
    ["cClassTrib ausente", { ...WRONG_HEALTH, cClassTrib: null }],
    ["cClassTrib inexistente", { ...WRONG_HEALTH, cClassTrib: "999999" }],
    ["cClassTrib sem lista de NBS", { nbs: OUTSIDE }],
    ["grupo de IBS e CBS ausente", { nbs: OUTSIDE, declared: false, calculated: false }],
    ["Simples Nacional", { ...WRONG_HEALTH, simplesOption: "3" }],
    ["MEI", { ...WRONG_HEALTH, simplesOption: "2" }],
    ["regime não informado", { ...WRONG_HEALTH, simplesOption: null }],
    ["competência não informada", { ...WRONG_HEALTH, competence: null }],
    ["leiaute desconhecido", { ...WRONG_HEALTH, version: "1.00" }],
    ["nota de crédito", { ...WRONG_HEALTH, purpose: "1" }],
  ])("não aponta: %s", (_name, options) => {
    expect(nbsFindings(options)).toEqual([]);
  });

  it("lista incompleta nunca gera achado", () => {
    const partial = NBS_LIST_ENTRIES.filter(({ coverage }) => coverage === "partial");
    expect(partial.flatMap(({ classTribs }) => classTribs)).toHaveLength(5);
    for (const list of partial) {
      expect(isNbsInList(list, OUTSIDE)).toBe(false);
      for (const cClassTrib of list.classTribs) {
        expect(nbsFindings({ ...REDUCED_60, cClassTrib, nbs: OUTSIDE }), cClassTrib).toEqual([]);
      }
    }
  });

  it("toda lista fechada tem conferência", () => {
    const closed = NBS_LIST_ENTRIES.filter(({ coverage }) => coverage === "closed");
    const classTribs = closed.flatMap((list) => list.classTribs);
    expect(classTribs).toEqual(["200029", "200041"]);
    for (const cClassTrib of classTribs) {
      expect(nbsFindings({ ...REDUCED_60, cClassTrib, nbs: OUTSIDE })).toHaveLength(1);
    }
  });
});

describe("lista de NBS incompleta na lei", () => {
  it("NBS fora da lista: não conferido, com os itens que faltam", () => {
    const { findings, notices, summary } = audit({ ...REDUCED_60, nbs: "122051900" });
    expect(findings).toEqual([]);
    expect(summary).toMatchObject({ errorCount: 0, warningCount: 0, noticesCount: 1 });
    expect(notices).toEqual([
      {
        code: "NOT_CHECKED",
        itemNumber: null,
        group: "cNBS",
        message:
          'A NBS 1.2205.19.00 da nota não está entre as que a lei traz para o cClassTrib "200028" (Fornecimento dos serviços de educação), mas a lei não informa a NBS do item 9. Por isso, não dá para afirmar se os dois códigos combinam (LC 214/2025, art. 129; LC 214/2025, Anexo II).',
        action:
          "Confira se o serviço prestado é um dos previstos para o cClassTrib 200028 e se a NBS (cNBS) corresponde a ele.",
      },
    ]);
  });

  it.each([
    ["200028", "do item 9.", "Anexo II)"],
    ["200038", "do item 34.", "Anexo IX)"],
    ["200039", "dos itens 49, 50, 51, 52, 53 e 54.", "Anexo X)"],
    ["200043", "dos itens 1.6, 1.7, 1.10, 1.11 e 1.12.", "Anexo XI)"],
    ["200044", "dos itens 1.6, 1.7, 1.10, 1.11 e 1.12.", "Anexo XI)"],
  ])("cClassTrib %s", (cClassTrib, items, annex) => {
    const [notice, ...others] = audit({ ...REDUCED_60, cClassTrib, nbs: OUTSIDE }).notices;
    expect(others).toEqual([]);
    expect(notice?.message).toContain(`a lei não informa a NBS ${items}`);
    expect(notice?.message).toContain(annex);
    // NBS da lista ou ausente: nada a dizer.
    for (const nbs of listDigits(cClassTrib)) {
      expect(audit({ ...REDUCED_60, cClassTrib, nbs }).notices, nbs).toEqual([]);
    }
    expect(audit({ ...REDUCED_60, cClassTrib }).notices).toEqual([]);
  });

  it("só na competência de 2026 e no regime regular", () => {
    const groups = (options: NfseOptions) =>
      audit({ ...REDUCED_60, nbs: OUTSIDE, ...options }).notices.map(({ group }) => group);
    expect(groups({ competence: "2025-12-31" })).toEqual(["dCompet"]);
    expect(groups({ competence: "2026-01-01" })).toEqual(["cNBS"]);
    expect(groups({ competence: "2026-12-31" })).toEqual(["cNBS"]);
    expect(groups({ competence: "2027-01-01" })).toEqual(["dCompet"]);
    expect(groups({ simplesOption: "3" })).toEqual(["opSimpNac"]);
  });

  it("lista fechada só gera não conferido quando as fontes divergem", () => {
    for (const options of [WRONG_HEALTH, { ...SPORTS, nbs: OUTSIDE }]) {
      expect(audit(options).notices).toEqual([]);
    }
  });
});

describe("NBS em que as fontes oficiais divergem", () => {
  const DISPUTED = ["122011100", "123030000"];

  it.each([
    ["122011100", "1.2201.11.00"],
    ["123030000", "1.2303.00.00"],
  ])("200029 com %s: não conferido, e não incompatível", (nbs, formatted) => {
    const { findings, notices } = audit({ ...HEALTH, nbs });
    expect(findings).toEqual([]);
    expect(notices).toEqual([
      {
        code: "NOT_CHECKED",
        itemNumber: null,
        group: "cNBS",
        message: `A NBS ${formatted} da nota não está entre as que a lei traz para o cClassTrib "200029" (Fornecimento dos serviços de saúde humana), mas o Anexo VIII da NFS-e, tabela oficial preliminar e sem força de regra, liga os dois códigos. Por isso, não dá para afirmar se os dois códigos combinam (LC 214/2025, art. 130; LC 214/2025, Anexo III).`,
        action:
          "Confira se o serviço prestado é um dos previstos para o cClassTrib 200029 e se a NBS (cNBS) corresponde a ele.",
      },
    ]);
    expect(toInvoice({ ...HEALTH, nbs }).status).toBe("nao_conferido");
  });

  it("a exceção só vale enquanto a lei não trouxer a NBS", () => {
    for (const nbs of DISPUTED) {
      expect(isNbsInList(findNbsList("200029", "2026-12-15")!, nbs), nbs).toBe(false);
    }
  });

  it("não se estende a NBS vizinha nem a outro cClassTrib", () => {
    for (const nbs of ["122011200", "122012000", "123031000", OUTSIDE]) {
      expect(nbsFindings({ ...HEALTH, nbs }), nbs).toHaveLength(1);
    }
    for (const nbs of DISPUTED) {
      expect(nbsFindings({ ...SPORTS, nbs }), nbs).toHaveLength(1);
    }
  });

  it("só na competência de 2026 e no regime regular", () => {
    const groups = (options: NfseOptions) =>
      audit({ ...HEALTH, nbs: "122011100", ...options }).notices.map(({ group }) => group);
    expect(groups({ competence: "2025-12-31" })).toEqual(["dCompet"]);
    expect(groups({ competence: "2026-01-01" })).toEqual(["cNBS"]);
    expect(groups({ competence: "2026-12-31" })).toEqual(["cNBS"]);
    expect(groups({ competence: "2027-01-01" })).toEqual(["dCompet"]);
    expect(groups({ simplesOption: "3" })).toEqual(["opSimpNac"]);
  });
});

describe("CR109 no relatório", () => {
  it("é aviso: a nota não tem divergência, mas também não sai como conferida", () => {
    const { summary, taxes } = audit(WRONG_HEALTH);
    expect(summary).toMatchObject({
      findingsCount: 1,
      errorCount: 0,
      warningCount: 1,
      noticesCount: 0,
      isValid: true,
    });
    // O valor foi recalculado com a redução do cClassTrib, que está em dúvida.
    expect(taxes.map(({ status }) => status)).toEqual([
      "nao_conferido_parcial",
      "nao_conferido_parcial",
    ]);
    const invoice = toInvoice(WRONG_HEALTH);
    expect(invoice).toMatchObject({ status: "nao_conferido", findingsCount: 1, warningsCount: 1 });
    expect(buildBatchReport([invoice]).summary).toMatchObject({
      okCount: 0,
      divergentCount: 0,
      notCheckedCount: 1,
      totalOccurrences: 1,
    });
    expect(toInvoice({})).not.toHaveProperty("warningsCount");
  });

  it("não esconde nem soma nada quando há erro na mesma nota", () => {
    const missingReduction = { ...HEALTH, uf: {}, mun: {}, cbs: {} };
    const invoice = toInvoice({ ...missingReduction, nbs: OUTSIDE });
    const { causes } = groupByCause(invoice);
    expect(invoice).toMatchObject({ status: "divergencias", findingsCount: 6, warningsCount: 1 });
    expect(
      causes.map(({ title, severity, findings }) => [title, severity, findings.length]),
    ).toEqual([
      ["Redução de alíquota ausente", "error", 5],
      [null, "warning", 1],
    ]);
    const warning = causes[1]!;
    expect(warning).toMatchObject({ impact: null, notices: [] });
    const { ibsDifferenceCents, cbsDifferenceCents } = toInvoice(missingReduction);
    expect(invoice).toMatchObject({ ibsDifferenceCents, cbsDifferenceCents });
    expect(causes[0]!.impact).toMatchObject({ ibsDifferenceCents, cbsDifferenceCents });
  });

  it("cClassTrib de outro CST é um erro à parte", () => {
    const { causes } = groupByCause(toInvoice({ ...WRONG_HEALTH, cst: "000" }));
    const rules = causes.map(({ findings }) => findings.map(({ ruleCode }) => ruleCode));
    expect(rules).toContainEqual(["CR103"]);
    expect(rules).toContainEqual(["CR109"]);
  });

  it("sai como aviso no CSV e no JSON", () => {
    const report = buildBatchReport([toInvoice(WRONG_HEALTH)]);
    const [header, row] = formatReportAsCsv(report).trim().split("\r\n");
    const columns = header!.split(";");
    const cells = row!.split(";").map((cell) => cell.replace(/^"|"$/g, ""));
    const cell = (name: string) => cells[columns.indexOf(name)];
    expect(cell("resultado")).toBe("nao_conferido");
    expect(cell("tipo_registro")).toBe("aviso");
    expect(cell("codigo")).toBe("CR109");
    expect(cell("severidade")).toBe("warning");
    expect(cell("campo")).toBe("cNBS");
    const json = JSON.parse(formatReportAsJson(report)) as {
      invoices: { status: string; findings: Record<string, unknown>[] }[];
    };
    expect(json.invoices[0]).toMatchObject({
      status: "nao_conferido",
      findings: [{ ruleCode: "CR109", severity: "warning", expectedKind: "criterion" }],
    });
  });
});
