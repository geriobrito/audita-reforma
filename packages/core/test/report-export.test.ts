import { constants } from "node:buffer";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_BATCH_LIMITS,
  auditNfeXml,
  auditXml,
  buildBatchReport,
  createBatchCollector,
  createErrorInvoiceReport,
  createInvoiceReportFromAudit,
  createLegalBasisRegistry,
  formatReportAsCsv,
  formatReportAsJson,
  generateReportCsv,
  generateReportJson,
  getNoticeKind,
} from "../src/index.js";
import type {
  AuditFinding,
  AuditNotice,
  AuditResult,
  BatchAuditReport,
  ContextConfirmation,
  LegalBasis,
} from "../src/index.js";
import { DEFAULT_TOTAL, buildGIbsCbs, buildNfe } from "./nfe-builder.js";
import { loadFixture } from "./support/tax-adjustment-xml.js";

interface JsonReport {
  readonly schemaVersion: number;
  readonly occurrenceLimit: number;
  readonly summary: Record<string, number | string>;
  readonly invoices: ReadonlyArray<{
    readonly file: string;
    readonly status: string;
    readonly duplicateOf: { file: string; hasSameResult: boolean } | null;
    readonly findingsCount: number;
    readonly noticesCount: number;
    readonly omittedOccurrences: number;
    readonly findings: ReadonlyArray<{
      ruleCode: string;
      expectedKind: string;
      legalBasisId: string;
      message: string;
    }>;
    readonly causes: ReadonlyArray<{
      number: number;
      title: string | null;
      findingIndexes: number[];
      noticeIndexes: number[];
      impact: Record<string, number | string> | null;
    }>;
    readonly notices: readonly unknown[];
    readonly error: { code: string } | null;
  }>;
  readonly legalBases: Record<string, LegalBasis & { summary: string }>;
}

const parseJson = (report: BatchAuditReport) =>
  JSON.parse(formatReportAsJson(report)) as JsonReport;

const KEY = "51261200000000000191550010000000011000000010";

function auditNote(options: { cbsValue?: string; name?: string; key?: string } = {}): AuditResult {
  const { cbsValue, name, key } = options;
  const xml = buildNfe({
    cst: "000",
    cClassTrib: "000001",
    inner: buildGIbsCbs(cbsValue ? { cbsValue } : {}),
    total: DEFAULT_TOTAL.replace("<vCBS>9.00", `<vCBS>${cbsValue ?? "9.00"}`),
    emit: `<CNPJ>00000000000191</CNPJ><xNome>${name ?? "EMPRESA SINTETICA"}</xNome><CRT>3</CRT>`,
  });
  return auditNfeXml(key ? xml.replace("<infNFe ", `<infNFe Id="NFe${key}" `) : xml);
}

const toInvoice = (file: string, result: AuditResult) =>
  createInvoiceReportFromAudit(file, file, result);

/** Nota sintética compacta de 990 itens sem CST nem cClassTrib: 1.981 achados em 48 KB. */
function auditLargeNote(): AuditResult {
  const items = Array.from(
    { length: 990 },
    (_, index) => `<det nItem="${index + 1}"><imposto><IBSCBS/></imposto></det>`,
  ).join("");
  return auditNfeXml(
    `<NFe><infNFe><ide><mod>55</mod><dhEmi>2026-12-15</dhEmi><finNFe>1</finNFe></ide>${items}</infNFe></NFe>`,
  );
}

/** Uma causa com cinco achados, uma com aviso ligado, duas soltas e uma nota só com aviso. */
function buildCausesReport(maxOccurrences?: number): BatchAuditReport {
  const fixtures = [
    "nfe-reducao-ausente.xml",
    "nfe-simples-puro-com-regime-regular.xml",
    "nfe-cr003-cclasstrib-incompativel.xml",
    "nfe-compra-governamental-com-reducao.xml",
  ];
  return buildBatchReport(
    fixtures.map((name) => toInvoice(name, auditNfeXml(loadFixture(name)))),
    undefined,
    maxOccurrences,
  );
}

/** Separa o CSV em registros e campos conforme a RFC 4180, com `;`. */
function parseCsv(content: string): string[][] {
  const rows: string[][] = [[]];
  const pattern = /("(?:[^"]|"")*"|[^;\r\n]*)(;|\r\n|$)/gy;
  for (const match of content.matchAll(pattern)) {
    const raw = match[1]!;
    rows.at(-1)!.push(raw.startsWith('"') ? raw.slice(1, -1).replace(/""/g, '"') : raw);
    if (match[2] === "\r\n") {
      rows.push([]);
    } else if (match[2] === "") {
      break;
    }
  }
  return rows.filter((row) => row.length > 1);
}

function readCsv(report: BatchAuditReport): ReadonlyArray<Record<string, string>> {
  const [headers, ...rows] = parseCsv(formatReportAsCsv(report));
  return rows.map((row) => {
    expect(row).toHaveLength(headers!.length);
    return Object.fromEntries(headers!.map((header, index) => [header, row[index]!]));
  });
}

const CONTEXT_FIXTURES = [
  "nfse-sem-destaque-com-intermediario.xml",
  "nfe-valida.xml",
  "nfse-sem-pis-cofins.xml",
];

/** Lote com uma nota em cada situação, inclusive arquivo com erro e nota repetida. */
function buildContextReport(confirmations: readonly ContextConfirmation[]): BatchAuditReport {
  const audited = CONTEXT_FIXTURES.map((noteId) =>
    toInvoice(noteId, auditXml(loadFixture(noteId), { confirmations, noteId })),
  );
  return buildBatchReport([
    ...audited,
    createErrorInvoiceReport("erro.xml", "erro.xml", "FILE_READ_ERROR", "Falha."),
    { ...audited[0]!, filePath: "copia.xml", displayPath: "copia.xml" },
  ]);
}

/** Tamanho somado e o da maior parte, em caracteres, sem guardar o relatório na memória. */
function measureParts(parts: Iterable<string>): {
  readonly total: number;
  readonly largest: number;
} {
  let total = 0;
  let largest = 0;
  for (const { length } of parts) {
    total += length;
    largest = Math.max(largest, length);
  }
  return { total, largest };
}

describe("lote grande: 423 notas de 990 itens (837.963 achados)", () => {
  const large = auditLargeNote();
  const invoices = Array.from({ length: 423 }, (_, index) => toInvoice(`n${index}.xml`, large));

  const report = buildBatchReport(invoices);
  const unlimited = buildBatchReport(invoices.slice(0, 120), "teste", Number.POSITIVE_INFINITY);
  /** Folga para um lote com mensagens mais longas do que as deste. */
  const MAX_LENGTH = constants.MAX_STRING_LENGTH / 4;

  it("exporta JSON sem estourar o tamanho máximo de string", () => {
    expect(large.findings).toHaveLength(1981);
    const text = formatReportAsJson(report);
    expect(text.length).toBeLessThan(MAX_LENGTH);
    const json = JSON.parse(text) as JsonReport;
    expect(json.invoices).toHaveLength(423);
    expect(json.summary.divergentCount).toBe(423);
    expect(json.summary.totalOccurrences).toBe(837_963);
    expect(json.summary.omittedOccurrences).toBe(837_963 - DEFAULT_BATCH_LIMITS.maxOccurrences);
  });

  it("exporta CSV sem estourar o tamanho máximo de string", () => {
    const { length } = formatReportAsCsv(report);
    expect(length).toBeGreaterThan(1_000_000);
    expect(length).toBeLessThan(MAX_LENGTH);
  });

  it.each([
    ["JSON", generateReportJson],
    ["CSV", generateReportCsv],
  ])("entrega o %s em partes pequenas, mesmo sem limite de ocorrências", (_format, generate) => {
    expect(unlimited.summary.omittedOccurrences).toBe(0);
    const { total, largest } = measureParts(generate(unlimited));
    expect(total).toBeGreaterThan(20_000_000);
    expect(largest).toBeLessThan(1_100_000);
  });
});

describe("relatório maior do que uma string comporta", () => {
  // O lote acima fica longe do máximo do V8. Mensagens de 64 Ki passam dele com poucos achados. Só
  // o CSV, porque JSON.stringify levaria mais de 1 s nesse volume; as partes dos dois saem de
  // joinInParts, e o tamanho das do JSON é conferido acima.
  it("sai em partes, porque uma string única estouraria", () => {
    const messageLength = 64 * 1024;
    const [finding] = auditLargeNote().findings;
    const findings = Array.from<AuditFinding>({
      length: Math.ceil(constants.MAX_STRING_LENGTH / messageLength),
    }).fill({ ...finding!, message: "x".repeat(messageLength) });
    const invoice = {
      ...toInvoice("n.xml", auditNote()),
      findings,
      findingsCount: findings.length,
    };
    const { total, largest } = measureParts(generateReportCsv(buildBatchReport([invoice])));
    expect(total).toBeGreaterThan(constants.MAX_STRING_LENGTH);
    expect(largest).toBeLessThan(1_200_000);
  });
});

describe("código de cada fundamentação", () => {
  const basis = auditNote({ cbsValue: "14.00" }).findings[0]!.legalBasis;
  const table = { sourceId: "t", sourceSha256: "1" } as LegalBasis["officialTable"] & object;
  const variants: readonly LegalBasis[] = [
    basis,
    { ...basis, articles: [...basis.articles, "outro"] },
    { ...basis, articles: ["outro", ...basis.articles.slice(1)] },
    { ...basis, legislation: "outra" },
    { ...basis, technicalNote: "outra" },
    { ...basis, schemaProvenance: { ...basis.schemaProvenance, sha256: "outro" } },
    { ...basis, officialTable: table },
    { ...basis, officialTable: { ...table, sourceId: "u" } },
    { ...basis, officialTable: { ...table, sourceSha256: "2" } },
  ];

  it("repete o código só para a mesma fundamentação, em sequência ou alternada", () => {
    const { register, entries } = createLegalBasisRegistry();
    const expected = variants.map((_, index) => `CR004-${index + 1}`);
    const registerAll = () => variants.map((item) => register("CR004", structuredClone(item)));
    expect(registerAll()).toEqual(expected);
    expect(registerAll()).toEqual(expected);
    expect([basis, basis].map((item) => register("CR005", item))).toEqual(["CR005-1", "CR005-1"]);
    expect(register("CR004", basis)).toBe("CR004-1");
    expect(entries()).toHaveLength(variants.length + 1);
  });
});

describe("limite de ocorrências por lote", () => {
  const wrong = auditNote({ cbsValue: "14.00" });

  it("tem padrão de 200 mil, somando achados e avisos", () => {
    expect(DEFAULT_BATCH_LIMITS.maxOccurrences).toBe(200_000);
    expect(buildBatchReport([]).occurrenceLimit).toBe(200_000);
  });

  it("omite só os detalhes: situação, contadores e somas continuam completos", () => {
    const collector = createBatchCollector(2);
    for (const file of ["a.xml", "b.xml", "c.xml"]) {
      collector.add(toInvoice(file, wrong));
    }
    const report = collector.build("teste");
    expect(wrong.findings).toHaveLength(1);
    expect(report.invoices.map((invoice) => invoice.findings.length)).toEqual([1, 1, 0]);
    expect(report.invoices[2]).toMatchObject({
      status: "divergencias",
      findingsCount: 1,
      noticesCount: 0,
      omittedOccurrences: 1,
      cbsDifferenceCents: 500n,
    });
    expect(report.summary).toMatchObject({
      divergentCount: 3,
      totalOccurrences: 3,
      omittedOccurrences: 1,
      totalCbsDifferenceCents: 1500n,
    });
  });

  it("avisa a omissão no JSON e no CSV, sem dizer que a nota está certa", () => {
    const report = buildBatchReport([toInvoice("a.xml", wrong), toInvoice("b.xml", wrong)], "t", 1);
    expect(parseJson(report).invoices[1]).toMatchObject({
      findingsCount: 1,
      omittedOccurrences: 1,
      findings: [],
    });
    const rows = readCsv(report).filter((row) => row.arquivo === "b.xml");
    expect(rows.map((row) => row.tipo_registro)).toEqual(["detalhes_omitidos"]);
    expect(rows[0]?.resultado).toBe("divergencias");
    expect(rows[0]?.mensagem).toBe(
      "1 ocorrência desta nota sem detalhe: o lote passou do limite de 1 ocorrência. As somas e os contadores consideram todas.",
    );
  });

  it("conta avisos no limite, depois dos achados da mesma nota", () => {
    const noticeOnly = auditNfeXml(
      buildNfe({ cst: "620", cClassTrib: "620001", inner: "<gIBSCBSMono/>" }),
    );
    expect(noticeOnly.notices.length).toBeGreaterThan(0);
    const report = buildBatchReport(
      [toInvoice("a.xml", wrong), toInvoice("b.xml", noticeOnly)],
      "t",
      1,
    );
    expect(report.invoices[1]?.notices).toEqual([]);
    expect(report.invoices[1]?.omittedOccurrences).toBe(
      noticeOnly.findings.length + noticeOnly.notices.length,
    );
  });
});

describe("JSON do relatório (schemaVersion 2)", () => {
  it("traz cada fundamentação uma vez e o código dela em cada achado", () => {
    const report = buildBatchReport([
      toInvoice("a.xml", auditNote({ cbsValue: "14.00" })),
      toInvoice("b.xml", auditNote({ cbsValue: "15.00" })),
      toInvoice("c.xml", auditNote({ cbsValue: "1.00" })),
      createErrorInvoiceReport("d.xml", "d.xml", "XML_MALFORMED", 'texto com "aspas"'),
    ]);
    const json = parseJson(report);
    expect(json.schemaVersion).toBe(2);
    expect(json.invoices.flatMap((i) => i.findings.map((f) => f.legalBasisId))).toEqual([
      "CR004-1",
      "CR004-1",
      "CR004-2",
    ]);
    expect(Object.keys(json.legalBases)).toEqual(["CR004-1", "CR004-2"]);
    const { summary, ...basis } = json.legalBases["CR004-2"]!;
    expect(basis).toEqual(report.invoices[2]?.findings[0]?.legalBasis);
    expect(summary).toContain("art. 341-F, I e § 3º");
    expect(json.invoices[0]?.findings[0]).not.toHaveProperty("legalBasis");
    expect(json.invoices[3]).toMatchObject({ findings: [], error: { code: "XML_MALFORMED" } });
  });

  it("traz soma líquida, soma absoluta e nota repetida", () => {
    const wrong = auditNote({ cbsValue: "14.00", key: KEY });
    const json = parseJson(
      buildBatchReport([
        toInvoice("a.xml", wrong),
        toInvoice("b.xml", auditNote({ cbsValue: "4.00" })),
        toInvoice("c.xml", wrong),
      ]),
    );
    expect(json.summary).toMatchObject({
      duplicateCount: 1,
      totalCbsDifferenceCents: 0,
      totalCbsAbsoluteDifferenceCents: 1000,
      totalCbsAbsoluteDifferenceFormatted: "R$ 10,00",
    });
    expect(json.invoices[2]?.duplicateOf).toEqual({ file: "a.xml", hasSameResult: true });
  });

  it("traz as causas por posição dos achados e avisos, sem repetir nenhum", () => {
    const { invoices } = parseJson(buildCausesReport());
    expect(invoices.map(({ causes }) => causes)).toEqual([
      [
        {
          number: 1,
          title: "Redução de alíquota ausente",
          itemNumber: 1,
          severity: "error",
          findingIndexes: [0, 1, 2, 3, 4],
          noticeIndexes: [],
          impact: {
            ibsDifferenceCents: 120,
            ibsAbsoluteDifferenceCents: 120,
            cbsDifferenceCents: 1080,
            cbsAbsoluteDifferenceCents: 1080,
          },
        },
      ],
      [
        expect.objectContaining({
          title: "Grupo do Simples Nacional (gTribSN) ausente",
          findingIndexes: [0],
          noticeIndexes: [0],
          impact: null,
        }),
      ],
      [
        expect.objectContaining({ number: 1, title: null, findingIndexes: [0] }),
        expect.objectContaining({ number: 2, title: null, findingIndexes: [1] }),
      ],
      [],
    ]);
    expect(invoices[2]!.findings.map(({ expectedKind }) => expectedKind)).toEqual([
      "criterion",
      "criterion",
    ]);
    expect(invoices[0]!.findings.every(({ expectedKind }) => expectedKind === "value")).toBe(true);
  });

  it("não expõe o id interno do registro", () => {
    const content =
      formatReportAsJson(buildCausesReport()) + formatReportAsCsv(buildCausesReport());
    expect(content).not.toMatch(/CR\d{3}\.(?:g|missing|undue|unknown|other)|NFE\.special/);
  });

  it("com ocorrências omitidas, a causa só aponta as que restaram e não traz impacto", () => {
    const [cut] = parseJson(buildCausesReport(2)).invoices;
    expect(cut).toMatchObject({ omittedOccurrences: 3 });
    expect(cut!.causes).toEqual([
      expect.objectContaining({ findingIndexes: [0, 1], noticeIndexes: [], impact: null }),
    ]);
  });

  it("gera JSON válido para lote vazio", () => {
    expect(parseJson(buildBatchReport([]))).toMatchObject({ invoices: [], legalBases: {} });
  });
});

describe("CSV do relatório", () => {
  it("protege vírgula, tabulação e fórmula em campo textual com aspas", () => {
    const name = "ACME,=1+1,\tX";
    const report = buildBatchReport([toInvoice("a.xml", auditNote({ name }))]);
    const content = formatReportAsCsv(report);
    expect(content).toContain(`;"${name}";`);
    // Fora das aspas só há separador, número e campo vazio: nenhum texto fica exposto.
    const outsideQuotes = content
      .split("\r\n")
      .slice(1)
      .join("")
      .replace(/"(?:[^"]|"")*"/g, "");
    expect(outsideQuotes).toMatch(/^[;0-9-]*$/);
    expect(readCsv(report)[0]?.emitente_nome).toBe(name);
  });

  it("mantém número sem aspas nas colunas item e diferenca_centavos", () => {
    const content = formatReportAsCsv(
      buildBatchReport([toInvoice("a.xml", auditNote({ cbsValue: "4.00" }))]),
    );
    expect(content).toContain(';1;"IBSCBS.gIBSCBS.gCBS.vCBS";');
    expect(content).toContain(';-500;"R$ -5,00";');
  });

  it("traz o código da fundamentação em cada achado e a legenda no fim", () => {
    const report = buildBatchReport([
      toInvoice("a.xml", auditNote({ cbsValue: "14.00" })),
      toInvoice("b.xml", auditNote({ cbsValue: "15.00" })),
    ]);
    const rows = readCsv(report);
    expect(rows.map((row) => [row.arquivo, row.tipo_registro, row.fundamentacao])).toEqual([
      ["a.xml", "divergencia", "CR004-1"],
      ["b.xml", "divergencia", "CR004-1"],
      ["", "fundamentacao", "CR004-1"],
    ]);
    expect(rows[2]?.mensagem).toContain("LC 214/2025, art. 346");
  });

  it("traz o que fazer depois de repetida_de, só nas linhas de achado e de aviso", () => {
    const wrong = auditNote({ cbsValue: "14.00", key: KEY });
    const special = auditNfeXml(
      buildNfe({ cst: "620", cClassTrib: "620001", inner: "<gIBSCBSMono/>" }),
    );
    const report = buildBatchReport([
      toInvoice("a.xml", wrong),
      toInvoice("b.xml", wrong),
      toInvoice("c.xml", special),
      toInvoice("d.xml", auditNote()),
    ]);
    const [header] = formatReportAsCsv(report).split("\r\n");
    expect(header).toMatch(
      /;repetida_de;o_que_fazer;tipo_documento;data_competencia;causa;rejeicao;situacao_rejeicao;natureza$/,
    );
    const rows = readCsv(report);
    const actions = [...wrong.findings, ...wrong.findings, ...special.findings, ...special.notices];
    expect(
      rows
        .filter(({ tipo_registro }) => ["divergencia", "aviso"].includes(tipo_registro!))
        .map((row) => row.o_que_fazer),
    ).toEqual(actions.map(({ action }) => action));
    const others = rows.filter(
      ({ tipo_registro }) => !["divergencia", "aviso"].includes(tipo_registro!),
    );
    expect(new Set(others.map((row) => row.tipo_registro))).toEqual(
      new Set(["nota_repetida", "ok", "fundamentacao"]),
    );
    expect(others.every((row) => row.o_que_fazer === "")).toBe(true);
  });

  it("a natureza, na última coluna, separa divergência, aviso e não conferido", () => {
    const early = loadFixture("nfe-cr004-cbs-divergente.xml").replace("2026-12-15T", "2025-12-15T");
    const report = buildBatchReport([
      ...["nfe-valida", "nfe-cr004-cbs-divergente", "nfe-cr007-compra-municipio-divergente"].map(
        (name) => toInvoice(name, auditNfeXml(loadFixture(`${name}.xml`))),
      ),
      toInvoice("2025", auditNfeXml(early)),
    ]);
    const rows = readCsv(report).filter(({ arquivo }) => arquivo !== "");
    expect(
      rows.map((row) => [
        row.tipo_registro,
        row.severidade,
        row.campo?.split(".").at(-1),
        row.natureza,
      ]),
    ).toEqual([
      ["ok", "", "", ""],
      ["divergencia", "error", "vCBS", "divergencia"],
      ["aviso", "info", "gTribCompraGov", "nao_conferido"],
      ["aviso", "info", "pIBSUF", "aviso"],
      ["aviso", "info", "pIBSMun", "aviso"],
      ["nota_repetida", "info", "", ""],
      ["aviso", "warning", "cClassTrib", "aviso"],
      ["aviso", "warning", "vCBS", "aviso"],
      ["aviso", "warning", "cClassTrib", "aviso"],
    ]);

    // No JSON, só o aviso NOT_CHECKED tem natureza; no achado, quem diz é a gravidade.
    const { schemaVersion, invoices } = JSON.parse(formatReportAsJson(report)) as {
      schemaVersion: number;
      invoices: Record<"findings" | "notices", Record<string, unknown>[]>[];
    };
    expect(schemaVersion).toBe(2);
    expect(invoices[2]?.notices.map(({ code, kind }) => [code, kind])).toEqual([
      ["NOT_CHECKED", "unchecked"],
      ["NOT_CHECKED", "warning"],
      ["NOT_CHECKED", "warning"],
    ]);
    expect(invoices.flatMap(({ findings }) => findings).some((item) => "kind" in item)).toBe(false);
  });

  it("aviso sem natureza vale como não conferido", () => {
    const invoice = toInvoice("a", auditNfeXml(loadFixture("nfe-cr007-ibs-divergente.xml")));
    const notices = invoice.notices.map((notice): AuditNotice => {
      const { code, itemNumber, group, message, action } = notice;
      return { code, itemNumber, group, message, action };
    });
    const report = buildBatchReport([{ ...invoice, notices }]);
    expect(notices.map(getNoticeKind)).toEqual(["unchecked", "unchecked"]);
    expect(readCsv(report).map(({ natureza }) => natureza)).toEqual([
      "nao_conferido",
      "nao_conferido",
    ]);
    expect(formatReportAsJson(report)).not.toContain('"kind":"warning"');
  });

  it("traz o número da causa, sem aspas, nos achados e nos avisos dela", () => {
    const rows = readCsv(buildCausesReport()).filter(({ tipo_registro }) =>
      ["divergencia", "aviso"].includes(tipo_registro!),
    );
    expect(rows.map((row) => [row.arquivo, row.tipo_registro, row.causa])).toEqual([
      ...Array.from({ length: 5 }, () => ["nfe-reducao-ausente.xml", "divergencia", "1"]),
      ["nfe-simples-puro-com-regime-regular.xml", "divergencia", "1"],
      ["nfe-simples-puro-com-regime-regular.xml", "aviso", "1"],
      ["nfe-cr003-cclasstrib-incompativel.xml", "divergencia", "1"],
      ["nfe-cr003-cclasstrib-incompativel.xml", "divergencia", "2"],
      ["nfe-compra-governamental-com-reducao.xml", "aviso", ""],
    ]);
    expect(formatReportAsCsv(buildCausesReport())).toMatch(/;"NF-e";;1;;;"aviso"\r\n/);
  });

  it("traz a rejeição prevista nas duas últimas colunas, só em achado que a tem", () => {
    const report = buildBatchReport([
      toInvoice("a.xml", auditNfeXml(loadFixture("nfe-reducao-divergente.xml"))),
      toInvoice("b.xml", auditNfeXml(loadFixture("nfe-cr001-sem-ibscbs.xml"))),
      toInvoice("c.xml", auditNfeXml(loadFixture("nfe-compra-governamental-com-reducao.xml"))),
    ]);
    const rows = readCsv(report).filter(({ tipo_registro }) => tipo_registro !== "fundamentacao");
    const active = (code: string, rule: string) => [
      `${code} (NT 2025.002 v1.62, regra ${rule})`,
      "ativa",
    ];
    expect(rows.map((row) => [row.rejeicao, row.situacao_rejeicao])).toEqual([
      active("1063", "UB65-10"),
      ["", ""],
      active("1034", "UB27-10"),
      ["", ""],
      active("1046", "UB46-10"),
      ["1115 (NT 2025.002 v1.62, regra UB12-10)", "ainda_nao_ativa"],
      ["", ""],
    ]);
  });

  it("sinaliza a nota repetida em todas as linhas dela", () => {
    const wrong = auditNote({ cbsValue: "14.00", key: KEY });
    const rows = readCsv(
      buildBatchReport([
        toInvoice("a.xml", wrong),
        toInvoice("b.xml", wrong),
        toInvoice("c.xml", auditNote({ key: KEY })),
      ]),
    );
    expect(rows.map((row) => [row.arquivo, row.tipo_registro, row.repetida_de])).toEqual([
      ["a.xml", "divergencia", ""],
      ["b.xml", "nota_repetida", "a.xml"],
      ["b.xml", "divergencia", "a.xml"],
      ["c.xml", "nota_repetida", "a.xml"],
      ["c.xml", "ok", "a.xml"],
      ["", "fundamentacao", ""],
    ]);
    expect(rows[1]?.mensagem).not.toContain("Atenção");
    expect(rows[3]?.mensagem).toContain("Atenção: o resultado da conferência é diferente");
  });
});

describe("respostas do usuário nos relatórios", () => {
  const [intermediary, valid, noPisCofins] = CONTEXT_FIXTURES as [string, string, string];
  const report = buildContextReport([
    { question: "digitalPlatform", answer: "none", scope: { noteIds: [intermediary] } },
    { question: "pisCofins", answer: "none", scope: { noteIds: [intermediary, valid] } },
    { question: "pisCofins", answer: "unknown", scope: { noteIds: [noPisCofins] } },
  ]);

  it("no JSON, vêm na nota, com pergunta, resposta, alcance, origem e efeito", () => {
    const json = JSON.parse(formatReportAsJson(report)) as {
      schemaVersion: number;
      invoices: { confirmations?: unknown; findings: object[]; notices: object[] }[];
    };
    expect(json.schemaVersion).toBe(2);
    const pisCofins = {
      question: "pisCofins",
      questionText: "Nesta nota, o que vale para o PIS e a Cofins da operação?",
      answer: "none",
      answerText: "Não há PIS nem Cofins devidos nesta operação",
      reach: "note",
      source: "user",
      effect: "no_effect",
    };
    const platform = {
      question: "digitalPlatform",
      questionText: "Nesta nota, houve plataforma digital na operação?",
      answer: "none",
      answerText: "Não houve plataforma digital",
      reach: "note",
      source: "user",
      effect: "applied",
    };
    expect(json.invoices.map(({ confirmations }) => confirmations)).toEqual([
      [platform, pisCofins],
      [pisCofins],
      undefined,
      undefined,
      [platform, pisCofins],
    ]);
    expect(json.invoices[0]!.findings).toEqual([
      expect.objectContaining({ ruleCode: "CR101", confirmedBy: ["digitalPlatform"] }),
    ]);
    // "Não sei" não é confirmação: a nota sai como sem contexto.
    expect(json.invoices[2]!.notices.some((notice) => "confirmedBy" in notice)).toBe(false);
  });

  it("no CSV, vêm em duas colunas no fim, em todas as linhas da nota", () => {
    const [header] = formatReportAsCsv(report).split("\r\n");
    const [plainHeader] = formatReportAsCsv(buildContextReport([])).split("\r\n");
    expect(header).toBe(`${plainHeader};contexto_confirmado;efeito_contexto`);

    const pisCofins =
      "Nesta nota, o que vale para o PIS e a Cofins da operação? Não há PIS nem Cofins devidos nesta operação";
    const both = [
      `Nesta nota, houve plataforma digital na operação? Não houve plataforma digital | ${pisCofins}`,
      "aplicada | sem_efeito",
    ];
    // readCsv confere que toda linha tem o número de colunas do cabeçalho.
    expect(
      readCsv(report).map((row) => [
        row.arquivo,
        row.tipo_registro,
        row.contexto_confirmado,
        row.efeito_contexto,
      ]),
    ).toEqual([
      [intermediary, "divergencia", ...both],
      [valid, "ok", pisCofins, "sem_efeito"],
      [noPisCofins, "aviso", "", ""],
      ["erro.xml", "erro", "", ""],
      ["copia.xml", "nota_repetida", ...both],
      ["copia.xml", "divergencia", ...both],
      ["", "fundamentacao", "", ""],
    ]);
  });

  it("sem resposta que valha, JSON e CSV não ganham campo nem coluna", () => {
    const unanswered = buildContextReport([
      { question: "digitalPlatform", answer: "unknown", scope: { noteIds: CONTEXT_FIXTURES } },
    ]);
    const plain = buildBatchReport([
      ...CONTEXT_FIXTURES.map((name) => toInvoice(name, auditXml(loadFixture(name)))),
      createErrorInvoiceReport("erro.xml", "erro.xml", "FILE_READ_ERROR", "Falha."),
      toInvoice("copia.xml", auditXml(loadFixture(intermediary))),
    ]);
    expect(formatReportAsJson(unanswered)).toBe(formatReportAsJson(plain));
    expect(formatReportAsCsv(unanswered)).toBe(formatReportAsCsv(plain));
    expect(formatReportAsJson(plain) + formatReportAsCsv(plain)).not.toMatch(
      /confirmations|confirmedBy|contexto_confirmado|efeito_contexto/,
    );
  });
});
