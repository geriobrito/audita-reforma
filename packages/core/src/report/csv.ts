import type {
  AppliedConfirmation,
  AuditFinding,
  AuditNotice,
  RejectionStatus,
} from "../types.js";
import { getNoticeKind } from "../rules/tax-summary.js";
import { numberCauses } from "./causes.js";
import {
  describeConfirmation,
  describeDuplicateInvoice,
  describeInvoiceOmission,
  formatSignedCentsForCsv,
  formatTaxId,
} from "./format-helpers.js";
import { createLegalBasisRegistry, joinInParts } from "./parts.js";
import { formatRejectionCode } from "./rejection.js";
import type { BatchAuditReport, BatchInvoiceReport } from "./types.js";

const CSV_SEPARATOR = ";";
const INVOICE_COLUMNS = [
  "arquivo",
  "chave_acesso",
  "emitente_documento",
  "emitente_nome",
  "data_emissao",
  "resultado",
] as const;
const OCCURRENCE_COLUMNS = [
  "tipo_registro",
  "codigo",
  "severidade",
  "item",
  "campo",
  "valor_esperado",
  "valor_encontrado",
  "diferenca_centavos",
  "diferenca_formatada",
  "fundamentacao",
  "mensagem",
] as const;
const DUPLICATE_COLUMN = "repetida_de";
const ACTION_COLUMN = "o_que_fazer";
/** Sempre no fim: as posições das anteriores não mudam para quem importa o arquivo. */
const DOCUMENT_COLUMNS = ["tipo_documento", "data_competencia"] as const;
/** Número da causa na nota: linhas com o mesmo arquivo e a mesma causa são um problema só. */
const CAUSE_COLUMN = "causa";
/** Rejeição prevista para o achado e a situação dela na data de emissão da nota. */
const REJECTION_COLUMNS = ["rejeicao", "situacao_rejeicao"] as const;
/** Divergência, aviso ou não conferido; vazia nas linhas que não são ocorrência da nota. */
const NATURE_COLUMN = "natureza";
/** Respostas do usuário e o efeito delas: só existem quando alguma nota do lote tem resposta. */
const CONTEXT_COLUMNS = ["contexto_confirmado", "efeito_contexto"] as const;
const CSV_HEADERS = [
  ...INVOICE_COLUMNS,
  ...OCCURRENCE_COLUMNS,
  DUPLICATE_COLUMN,
  ACTION_COLUMN,
  ...DOCUMENT_COLUMNS,
  CAUSE_COLUMN,
  ...REJECTION_COLUMNS,
  NATURE_COLUMN,
] as const;

type CsvColumn = (typeof CSV_HEADERS)[number] | (typeof CONTEXT_COLUMNS)[number];
type CsvRecord = Partial<Record<CsvColumn, string>>;

/** Colunas que trazem número inteiro gerado pelo núcleo; todas as outras são texto. */
const NUMERIC_COLUMNS: ReadonlySet<CsvColumn> = new Set([
  "item",
  "diferenca_centavos",
  CAUSE_COLUMN,
]);

const REJECTION_STATUS_CODES: Readonly<Record<RejectionStatus, string>> = {
  active: "ativa",
  inactive: "ainda_nao_ativa",
  undated: "sem_data",
  conflicting: "fontes_divergem",
};

const CONTEXT_EFFECT_CODES: Readonly<Record<AppliedConfirmation["effect"], string>> = {
  applied: "aplicada",
  conflict: "conflito",
  no_effect: "sem_efeito",
};
/** Separa as respostas da mesma nota, na mesma ordem nas duas colunas. */
const CONTEXT_SEPARATOR = " | ";

const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r\n]/;

/**
 * Mitiga CSV Formula Injection em campos textuais (especialmente dados originados de XML):
 * se iniciar com =, +, -, @, tab ou quebra de linha, prefixa com apóstrofo (').
 */
export function neutralizeCsvFormula(value: string): string {
  if (value.length > 0 && FORMULA_TRIGGER_REGEX.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Escapa uma célula de texto conforme a RFC 4180: sempre entre aspas, com as internas dobradas,
 * porque vírgula ou tabulação sem aspas viram separador em outras configurações de planilha.
 */
export function escapeCsvCell(value: string, neutralizeFormula = true): string {
  const safe = neutralizeFormula ? neutralizeCsvFormula(value) : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatCsvCells(columns: readonly CsvColumn[], record: CsvRecord): string {
  let cells = "";
  for (const column of columns) {
    const value = record[column] ?? "";
    cells += value === "" || NUMERIC_COLUMNS.has(column) ? value : escapeCsvCell(value);
    cells += CSV_SEPARATOR;
  }
  return cells;
}

/** Colunas da ocorrência no fim da linha; a última coluna do arquivo não leva separador. */
const TRAILING_COLUMNS = [CAUSE_COLUMN, ...REJECTION_COLUMNS, NATURE_COLUMN] as const;

/** Linhas de uma nota: as colunas dela se repetem em todas, então são escapadas uma só vez. */
function createRowFormatter(
  invoice: CsvRecord,
  hasContext: boolean,
): (occurrence: CsvRecord) => string {
  const prefix = formatCsvCells(INVOICE_COLUMNS, invoice);
  const duplicate = formatCsvCells([DUPLICATE_COLUMN], invoice);
  const suffix = formatCsvCells(DOCUMENT_COLUMNS, invoice);
  const context = hasContext ? formatCsvCells(CONTEXT_COLUMNS, invoice) : "";
  return (occurrence) => {
    const cells = `${prefix}${formatCsvCells(OCCURRENCE_COLUMNS, occurrence)}${duplicate}${formatCsvCells([ACTION_COLUMN], occurrence)}${suffix}${formatCsvCells(TRAILING_COLUMNS, occurrence)}${context}`;
    return `${cells.slice(0, -CSV_SEPARATOR.length)}\r\n`;
  };
}

function buildInvoiceColumns(invoice: BatchInvoiceReport): CsvRecord {
  const confirmations = invoice.confirmations ?? [];
  return {
    arquivo: invoice.displayPath,
    chave_acesso: invoice.accessKey ?? "",
    emitente_documento:
      invoice.issuerTaxId !== null ? formatTaxId(invoice.issuerTaxId, invoice.issuerTaxIdType) : "",
    emitente_nome: invoice.issuerName ?? "",
    data_emissao: invoice.issuedAt ?? "",
    resultado: invoice.status,
    repetida_de: invoice.duplicateOf?.file ?? "",
    tipo_documento: invoice.documentType ?? "",
    data_competencia: invoice.competenceDate ?? "",
    contexto_confirmado: confirmations.map(describeConfirmation).join(CONTEXT_SEPARATOR),
    efeito_contexto: confirmations
      .map(({ effect }) => CONTEXT_EFFECT_CODES[effect])
      .join(CONTEXT_SEPARATOR),
  };
}

function buildFindingColumns(
  finding: AuditFinding,
  legalBasisId: string,
  cause: number | undefined,
): CsvRecord {
  const { differenceCents, itemNumber, rejection } = finding;
  return {
    tipo_registro: finding.severity === "error" ? "divergencia" : "aviso",
    codigo: finding.ruleCode,
    severidade: finding.severity,
    item: itemNumber !== null ? String(itemNumber) : "",
    campo: finding.field,
    valor_esperado: finding.expected ?? "",
    valor_encontrado: finding.found ?? "",
    diferenca_centavos: differenceCents !== undefined ? String(differenceCents) : "",
    diferenca_formatada:
      differenceCents !== undefined ? formatSignedCentsForCsv(differenceCents) : "",
    fundamentacao: legalBasisId,
    mensagem: finding.message,
    o_que_fazer: finding.action,
    causa: cause?.toString() ?? "",
    rejeicao: rejection !== undefined ? formatRejectionCode(rejection) : "",
    situacao_rejeicao: rejection !== undefined ? REJECTION_STATUS_CODES[rejection.status] : "",
    natureza: finding.severity === "error" ? "divergencia" : "aviso",
  };
}

function buildNoticeColumns(notice: AuditNotice, cause: number | undefined): CsvRecord {
  return {
    tipo_registro: "aviso",
    codigo: notice.code,
    severidade: "info",
    item: notice.itemNumber !== null ? String(notice.itemNumber) : "",
    campo: notice.group,
    mensagem: notice.message,
    o_que_fazer: notice.action,
    causa: cause?.toString() ?? "",
    natureza: getNoticeKind(notice) === "warning" ? "aviso" : "nao_conferido",
  };
}

function* generateCsvRows(
  report: BatchAuditReport,
  includeBom: boolean,
): Generator<string, void, undefined> {
  const registry = createLegalBasisRegistry();
  const hasContext = report.invoices.some(({ confirmations }) => confirmations !== undefined);
  const headers = [...CSV_HEADERS, ...(hasContext ? CONTEXT_COLUMNS : [])];
  yield `${includeBom ? "\uFEFF" : ""}${headers.join(CSV_SEPARATOR)}\r\n`;

  for (const invoice of report.invoices) {
    const row = createRowFormatter(buildInvoiceColumns(invoice), hasContext);

    if (invoice.duplicateOf !== null) {
      yield row({
        tipo_registro: "nota_repetida",
        severidade: "info",
        mensagem: describeDuplicateInvoice(invoice.duplicateOf),
      });
    }
    if (invoice.error) {
      yield row({
        tipo_registro: "erro",
        codigo: invoice.error.code,
        severidade: "error",
        mensagem: invoice.error.message,
      });
      continue;
    }
    if (invoice.findingsCount === 0 && invoice.noticesCount === 0) {
      yield row({
        tipo_registro: "ok",
        diferenca_centavos: "0",
        diferenca_formatada: "R$ 0,00",
        mensagem: "Nenhuma divergência encontrada.",
      });
      continue;
    }
    const { byFinding, byNotice } = numberCauses(invoice);
    for (const [index, finding] of invoice.findings.entries()) {
      const legalBasisId = registry.register(finding.ruleCode, finding.legalBasis);
      yield row(buildFindingColumns(finding, legalBasisId, byFinding.get(index)));
    }
    for (const [index, notice] of invoice.notices.entries()) {
      yield row(buildNoticeColumns(notice, byNotice.get(index)));
    }
    if (invoice.omittedOccurrences > 0) {
      yield row({
        tipo_registro: "detalhes_omitidos",
        severidade: "info",
        mensagem: describeInvoiceOmission(invoice.omittedOccurrences, report.occurrenceLimit),
      });
    }
  }

  // Legenda: o texto de cada fundamentação citada, uma única vez.
  const legendRow = createRowFormatter({}, hasContext);
  for (const { id, summary } of registry.entries()) {
    yield legendRow({ tipo_registro: "fundamentacao", fundamentacao: id, mensagem: summary });
  }
}

export interface CsvReportOptions {
  /** Inclui o BOM UTF-8 (\uFEFF), para abertura direta no Excel pt-BR. */
  readonly includeBom?: boolean;
}

/** Gera o CSV (RFC 4180, separador `;`) em partes, para gravar ou baixar sem uma string única. */
export function generateReportCsv(
  report: BatchAuditReport,
  options: CsvReportOptions = {},
): Generator<string, void, undefined> {
  return joinInParts(generateCsvRows(report, options.includeBom === true));
}

/** CSV em uma única string. Para lotes grandes, use generateReportCsv. */
export function formatReportAsCsv(
  report: BatchAuditReport,
  options: CsvReportOptions = {},
): string {
  return [...generateReportCsv(report, options)].join("");
}
