import type { AppliedConfirmation, AuditFinding, AuditNotice } from "../types.js";
import { CONTEXT_QUESTIONS, getAnswerLabel } from "../context/questions.js";
import { getNoticeKind } from "../rules/tax-summary.js";
import { getExpectedKind, indexCauses } from "./causes.js";
import type { IndexedCause } from "./causes.js";
import { formatBigIntCentsBrl, formatTaxId } from "./format-helpers.js";
import { createLegalBasisRegistry, joinInParts } from "./parts.js";
import type { LegalBasisRegistry } from "./parts.js";
import type { BatchAuditReport, BatchInvoiceReport } from "./types.js";

const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_BIGINT = BigInt(Number.MIN_SAFE_INTEGER);

/**
 * Converte BigInt para inteiro JSON seguro quando cabe em Number.MAX_SAFE_INTEGER;
 * caso contrário preserva como string exata sem perda de precisão.
 */
function serializeExactCents(value: bigint): number | string {
  if (value <= MAX_SAFE_BIGINT && value >= MIN_SAFE_BIGINT) {
    return Number(value);
  }
  return value.toString();
}

/** Versão do formato JSON; muda quando a estrutura deixa de ser compatível. */
const JSON_SCHEMA_VERSION = 2;

function formatNetCents(cents: bigint | number): string {
  return formatBigIntCentsBrl(cents, { showPositiveSign: true });
}

function buildJsonHeader(report: BatchAuditReport): object {
  const { summary } = report;
  return {
    schemaVersion: JSON_SCHEMA_VERSION,
    cliVersion: report.cliVersion,
    coreVersion: report.coreVersion,
    dataManifestVersion: report.dataManifestVersion,
    dataTables: report.dataTables,
    occurrenceLimit: report.occurrenceLimit,
    summary: {
      totalInvoices: summary.totalInvoices,
      okCount: summary.okCount,
      divergentCount: summary.divergentCount,
      notCheckedCount: summary.notCheckedCount,
      errorCount: summary.errorCount,
      duplicateCount: summary.duplicateCount,
      totalOccurrences: summary.totalOccurrences,
      omittedOccurrences: summary.omittedOccurrences,
      totalIbsDifferenceCents: serializeExactCents(summary.totalIbsDifferenceCents),
      totalIbsDifferenceFormatted: formatNetCents(summary.totalIbsDifferenceCents),
      totalIbsAbsoluteDifferenceCents: serializeExactCents(summary.totalIbsAbsoluteDifferenceCents),
      totalIbsAbsoluteDifferenceFormatted: formatBigIntCentsBrl(
        summary.totalIbsAbsoluteDifferenceCents,
      ),
      totalCbsDifferenceCents: serializeExactCents(summary.totalCbsDifferenceCents),
      totalCbsDifferenceFormatted: formatNetCents(summary.totalCbsDifferenceCents),
      totalCbsAbsoluteDifferenceCents: serializeExactCents(summary.totalCbsAbsoluteDifferenceCents),
      totalCbsAbsoluteDifferenceFormatted: formatBigIntCentsBrl(
        summary.totalCbsAbsoluteDifferenceCents,
      ),
    },
  };
}

/** Resposta do usuário que atingiu a nota. */
function buildJsonConfirmation({ question, answer, reach, effect }: AppliedConfirmation): object {
  return {
    question,
    questionText: CONTEXT_QUESTIONS[question].ask(1),
    answer,
    answerText: getAnswerLabel(question, answer),
    reach,
    source: "user",
    effect,
  };
}

function buildJsonInvoice(invoice: BatchInvoiceReport): object {
  return {
    file: invoice.displayPath,
    status: invoice.status,
    document: {
      type: invoice.documentType,
      accessKey: invoice.accessKey,
      number: invoice.number,
      series: invoice.series,
      issuedAt: invoice.issuedAt,
      competenceDate: invoice.competenceDate,
      issuer:
        invoice.issuerTaxId !== null || invoice.issuerName !== null
          ? {
              taxId: invoice.issuerTaxId,
              taxIdType: invoice.issuerTaxIdType,
              taxIdFormatted:
                invoice.issuerTaxId !== null
                  ? formatTaxId(invoice.issuerTaxId, invoice.issuerTaxIdType)
                  : null,
              name: invoice.issuerName,
            }
          : null,
    },
    duplicateOf: invoice.duplicateOf,
    ibsDifferenceCents: serializeExactCents(invoice.ibsDifferenceCents),
    ibsDifferenceFormatted: formatNetCents(invoice.ibsDifferenceCents),
    ibsAbsoluteDifferenceCents: serializeExactCents(invoice.ibsAbsoluteDifferenceCents),
    cbsDifferenceCents: serializeExactCents(invoice.cbsDifferenceCents),
    cbsDifferenceFormatted: formatNetCents(invoice.cbsDifferenceCents),
    cbsAbsoluteDifferenceCents: serializeExactCents(invoice.cbsAbsoluteDifferenceCents),
    findingsCount: invoice.findingsCount,
    noticesCount: invoice.noticesCount,
    omittedOccurrences: invoice.omittedOccurrences,
    error: invoice.error,
    ...(invoice.confirmations !== undefined
      ? { confirmations: invoice.confirmations.map(buildJsonConfirmation) }
      : {}),
  };
}

function buildJsonFinding(finding: AuditFinding, registry: LegalBasisRegistry): object {
  const { expectedCents, foundCents, differenceCents } = finding;
  return {
    ruleCode: finding.ruleCode,
    severity: finding.severity,
    itemNumber: finding.itemNumber,
    field: finding.field,
    expected: finding.expected,
    expectedKind: getExpectedKind(finding),
    found: finding.found,
    ...(expectedCents !== undefined ? { expectedCents } : {}),
    ...(foundCents !== undefined ? { foundCents } : {}),
    ...(differenceCents !== undefined
      ? { differenceCents, differenceFormatted: formatNetCents(differenceCents) }
      : {}),
    legalBasisId: registry.register(finding.ruleCode, finding.legalBasis),
    message: finding.message,
    action: finding.action,
    rejection: finding.rejection ?? null,
    ...(finding.confirmedBy !== undefined ? { confirmedBy: finding.confirmedBy } : {}),
  };
}

function buildJsonNotice(notice: AuditNotice): object {
  const { code, itemNumber, group, message, action, confirmedBy } = notice;
  return {
    code,
    itemNumber,
    group,
    message,
    action,
    kind: getNoticeKind(notice),
    ...(confirmedBy !== undefined ? { confirmedBy } : {}),
  };
}

/** Causa da nota, com a posição (a partir de 0) dos achados e avisos dela em cada lista. */
function buildJsonCause({ cause, findingIndexes, noticeIndexes }: IndexedCause): object {
  const { number, title, itemNumber, severity, impact } = cause;
  return {
    number,
    title,
    itemNumber,
    severity,
    findingIndexes,
    noticeIndexes,
    impact:
      impact !== null
        ? {
            ibsDifferenceCents: serializeExactCents(impact.ibsDifferenceCents),
            ibsAbsoluteDifferenceCents: serializeExactCents(impact.ibsAbsoluteDifferenceCents),
            cbsDifferenceCents: serializeExactCents(impact.cbsDifferenceCents),
            cbsAbsoluteDifferenceCents: serializeExactCents(impact.cbsAbsoluteDifferenceCents),
          }
        : null,
  };
}

/** Lista JSON com um elemento por linha. */
function* generateJsonList<T>(
  items: readonly T[],
  toJson: (item: T) => object,
): Generator<string, void, undefined> {
  yield "[";
  let separator = "\n";
  for (const item of items) {
    yield separator + JSON.stringify(toJson(item));
    separator = ",\n";
  }
  yield items.length > 0 ? "\n]" : "]";
}

function* generateJsonPieces(report: BatchAuditReport): Generator<string, void, undefined> {
  const registry = createLegalBasisRegistry();
  // O objeto externo e o de cada nota são reabertos (sem a chave final) para receber as listas.
  yield JSON.stringify(buildJsonHeader(report), null, 2).slice(0, -2);
  yield ',\n  "invoices": [';
  let separator = "\n";
  for (const invoice of report.invoices) {
    yield separator + JSON.stringify(buildJsonInvoice(invoice)).slice(0, -1);
    separator = ",\n";
    yield ',"findings":';
    yield* generateJsonList(invoice.findings, (finding) => buildJsonFinding(finding, registry));
    yield ',"notices":';
    yield* generateJsonList(invoice.notices, buildJsonNotice);
    yield ',"causes":';
    yield* generateJsonList(indexCauses(invoice), buildJsonCause);
    yield "}";
  }
  const legalBases = Object.fromEntries(
    registry.entries().map(({ id, summary, basis }) => [id, { summary, ...basis }]),
  );
  yield `\n  ],\n  "legalBases": ${JSON.stringify(legalBases, null, 2)}\n}\n`;
}

/** Gera o JSON do relatório em partes, para gravar ou baixar sem uma string única. */
export function generateReportJson(report: BatchAuditReport): Generator<string, void, undefined> {
  return joinInParts(generateJsonPieces(report));
}

/** JSON em uma única string. Para lotes grandes, use generateReportJson. */
export function formatReportAsJson(report: BatchAuditReport): string {
  return [...generateReportJson(report)].join("");
}
