import type { BatchAuditReport } from "../types.js";
import {
  formatLegalBasisSummary,
  formatSignedCentsForCsv,
  formatTaxId,
} from "./format-helpers.js";

const CSV_SEPARATOR = ";";
const CSV_HEADERS = [
  "arquivo",
  "chave_acesso",
  "emitente_documento",
  "emitente_nome",
  "data_emissao",
  "resultado",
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
 * Escapa uma célula conforme RFC 4180 com separador `;` (aspas dobradas quando necessário).
 */
export function escapeCsvCell(value: string, neutralizeFormula = true): string {
  const safe = neutralizeFormula ? neutralizeCsvFormula(value) : value;
  const needsQuotes =
    safe.includes(CSV_SEPARATOR) ||
    safe.includes('"') ||
    safe.includes("\n") ||
    safe.includes("\r");
  if (!needsQuotes) {
    return safe;
  }
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatCsvRow(cells: readonly { value: string; isNumeric?: boolean }[]): string {
  return cells
    .map((cell) => escapeCsvCell(cell.value, cell.isNumeric !== true))
    .join(CSV_SEPARATOR);
}

/**
 * Gera o conteúdo CSV (RFC 4180, separador `;`).
 * Quando `includeBom` é true (padrão ao gravar arquivo via --saida), inclui BOM UTF-8 (\uFEFF)
 * para compatibilidade direta com Excel em português brasileiro.
 */
export function formatReportAsCsv(
  report: BatchAuditReport,
  options: { readonly includeBom?: boolean } = {},
): string {
  const rows: string[] = [CSV_HEADERS.join(CSV_SEPARATOR)];

  for (const invoice of report.invoices) {
    const baseCols = [
      { value: invoice.displayPath },
      { value: invoice.accessKey ?? "" },
      {
        value:
          invoice.issuerTaxId !== null
            ? formatTaxId(invoice.issuerTaxId, invoice.issuerTaxIdType)
            : "",
      },
      { value: invoice.issuerName ?? "" },
      { value: invoice.issuedAt ?? "" },
      { value: invoice.status },
    ];

    if (invoice.error) {
      rows.push(
        formatCsvRow([
          ...baseCols,
          { value: "erro" },
          { value: invoice.error.code },
          { value: "error" },
          { value: "" },
          { value: "" },
          { value: "" },
          { value: "" },
          { value: "", isNumeric: true },
          { value: "" },
          { value: "" },
          { value: invoice.error.message },
        ]),
      );
      continue;
    }

    if (invoice.findings.length === 0 && invoice.notices.length === 0) {
      rows.push(
        formatCsvRow([
          ...baseCols,
          { value: "ok" },
          { value: "" },
          { value: "" },
          { value: "" },
          { value: "" },
          { value: "" },
          { value: "" },
          { value: "0", isNumeric: true },
          { value: "R$ 0,00" },
          { value: "" },
          { value: "Nenhuma divergência encontrada." },
        ]),
      );
      continue;
    }

    for (const finding of invoice.findings) {
      rows.push(
        formatCsvRow([
          ...baseCols,
          { value: "divergencia" },
          { value: finding.ruleCode },
          { value: finding.severity },
          { value: finding.itemNumber !== null ? String(finding.itemNumber) : "", isNumeric: true },
          { value: finding.field },
          { value: finding.expected ?? "" },
          { value: finding.found ?? "" },
          {
            value:
              finding.differenceCents !== undefined ? String(finding.differenceCents) : "",
            isNumeric: true,
          },
          {
            value:
              finding.differenceCents !== undefined
                ? formatSignedCentsForCsv(finding.differenceCents)
                : "",
          },
          { value: formatLegalBasisSummary(finding.legalBasis) },
          { value: finding.message },
        ]),
      );
    }

    for (const notice of invoice.notices) {
      rows.push(
        formatCsvRow([
          ...baseCols,
          { value: "aviso" },
          { value: notice.code },
          { value: "info" },
          { value: notice.itemNumber !== null ? String(notice.itemNumber) : "", isNumeric: true },
          { value: notice.group },
          { value: "" },
          { value: "" },
          { value: "", isNumeric: true },
          { value: "" },
          { value: "" },
          { value: notice.message },
        ]),
      );
    }
  }

  const content = `${rows.join("\r\n")}\r\n`;
  return options.includeBom ? `\uFEFF${content}` : content;
}
