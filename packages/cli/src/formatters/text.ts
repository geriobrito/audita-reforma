import { createLegalBasisRegistry, joinInParts } from "@audita-reforma/core";
import type { LegalBasisRegistry } from "@audita-reforma/core";
import type { BatchAuditReport, BatchInvoiceReport, BatchSummary } from "../types.js";
import {
  describeBatchOmission,
  describeDuplicateInvoice,
  describeInvoiceOmission,
  formatBigIntCentsBrl,
  formatIssuedAtPtBr,
  formatStatusLabel,
  formatTaxId,
} from "./format-helpers.js";

function formatIssuerLine(invoice: BatchInvoiceReport): string {
  const doc = formatTaxId(invoice.issuerTaxId, invoice.issuerTaxIdType);
  if (doc === "-" && !invoice.issuerName) {
    return "-";
  }
  if (invoice.issuerName && doc !== "-") {
    return `${doc} — ${invoice.issuerName}`;
  }
  return invoice.issuerName ?? doc;
}

function* generateInvoiceLines(
  invoice: BatchInvoiceReport,
  occurrenceLimit: number,
  registry: LegalBasisRegistry,
): Generator<string, void, undefined> {
  yield `[${formatStatusLabel(invoice.status)}] ${invoice.displayPath}`;
  yield `  Chave de acesso : ${invoice.accessKey ?? "-"}`;
  yield `  Emitente        : ${formatIssuerLine(invoice)}`;
  yield `  Data de emissão : ${formatIssuedAtPtBr(invoice.issuedAt)}`;
  if (invoice.duplicateOf !== null) {
    yield `  Nota repetida   : ${describeDuplicateInvoice(invoice.duplicateOf)}`;
  }

  if (invoice.error) {
    yield `  Erro [${invoice.error.code}]: ${invoice.error.message}`;
    return;
  }

  if (invoice.findings.length > 0) {
    yield `  Divergências (${invoice.findingsCount}):`;
    for (const finding of invoice.findings) {
      const itemLabel = finding.itemNumber !== null ? `Item ${finding.itemNumber}` : "Total da NF-e";
      const sevLabel = finding.severity === "error" ? "erro" : "alerta";
      yield `    - [${finding.ruleCode}] (${sevLabel}) ${itemLabel} | Campo: ${finding.field}`;
      yield `      Mensagem: ${finding.message}`;
      if (finding.expected !== null || finding.found !== null) {
        const diffPart =
          finding.differenceCents !== undefined
            ? ` | Diferença: ${formatBigIntCentsBrl(finding.differenceCents, { showPositiveSign: true })}`
            : "";
        yield `      Esperado: ${finding.expected ?? "-"} | Encontrado: ${finding.found ?? "-"}${diffPart}`;
      }
      yield `      Fundamentação: ${registry.register(finding.ruleCode, finding.legalBasis)}`;
    }
  }

  if (invoice.notices.length > 0) {
    yield `  Avisos — não conferido (${invoice.noticesCount}):`;
    for (const notice of invoice.notices) {
      const itemLabel = notice.itemNumber !== null ? `Item ${notice.itemNumber}` : "Documento";
      yield `    - [${notice.code}] ${itemLabel} (${notice.group}): ${notice.message}`;
    }
  }

  if (invoice.omittedOccurrences > 0) {
    yield `  Detalhes omitidos: ${describeInvoiceOmission(invoice.omittedOccurrences, occurrenceLimit)}`;
  }
}

function formatNetCents(cents: bigint): string {
  return formatBigIntCentsBrl(cents, { showPositiveSign: true });
}

/** Diferença líquida e absoluta lado a lado: a líquida sozinha esconde erros que se compensam. */
function formatDifferences(summary: BatchSummary): { readonly ibs: string; readonly cbs: string } {
  return {
    ibs: `líquida ${formatNetCents(summary.totalIbsDifferenceCents)} | absoluta ${formatBigIntCentsBrl(summary.totalIbsAbsoluteDifferenceCents)}`,
    cbs: `líquida ${formatNetCents(summary.totalCbsDifferenceCents)} | absoluta ${formatBigIntCentsBrl(summary.totalCbsAbsoluteDifferenceCents)}`,
  };
}

function* generateTextLines(report: BatchAuditReport): Generator<string, void, undefined> {
  const registry = createLegalBasisRegistry();
  const tablesInfo = report.dataTables
    .map((entry) => `${entry.table}=${entry.documentVersion}`)
    .join(", ");

  yield `Audita Reforma CLI v${report.cliVersion} (núcleo v${report.coreVersion})`;
  yield `Tabelas oficiais: ${tablesInfo}`;
  yield "=".repeat(72);

  if (report.invoices.length === 0) {
    yield "Nenhum arquivo XML encontrado.";
  }
  for (const invoice of report.invoices) {
    yield* generateInvoiceLines(invoice, report.occurrenceLimit, registry);
    yield "";
  }

  const legalBases = registry.entries();
  if (legalBases.length > 0) {
    yield "=".repeat(72);
    yield "FUNDAMENTAÇÃO";
    for (const { id, summary } of legalBases) {
      yield `  ${id}: ${summary}`;
    }
  }

  const s = report.summary;
  const differences = formatDifferences(s);
  yield "=".repeat(72);
  yield "RESUMO FINAL";
  yield `  Total de notas     : ${s.totalInvoices}`;
  yield `  OK                 : ${s.okCount}`;
  yield `  Com divergências   : ${s.divergentCount}`;
  yield `  Não conferidas     : ${s.notCheckedCount}`;
  yield `  Erros              : ${s.errorCount}`;
  yield `  Repetidas          : ${s.duplicateCount}`;
  yield `  Diferença IBS (itens): ${differences.ibs}`;
  yield `  Diferença CBS (itens): ${differences.cbs}`;
  if (s.duplicateCount > 0) {
    yield "  Cada chave de acesso entra uma única vez nas diferenças.";
  }
  if (s.omittedOccurrences > 0) {
    yield `  Atenção: ${describeBatchOmission(s.omittedOccurrences, report.occurrenceLimit)}`;
  }
}

function* appendLineBreaks(lines: Iterable<string>): Generator<string, void, undefined> {
  for (const line of lines) {
    yield `${line}\n`;
  }
}

/** Gera o relatório de texto em partes, para gravar ou exibir sem uma string única. */
export function generateReportText(report: BatchAuditReport): Generator<string, void, undefined> {
  return joinInParts(appendLineBreaks(generateTextLines(report)));
}

export function formatSavedFileNotice(outputPath: string, report: BatchAuditReport): string {
  const s = report.summary;
  const differences = formatDifferences(s);
  const lines = [
    `Relatório gravado em: ${outputPath}`,
    `Resumo: ${s.totalInvoices} nota(s) | OK: ${s.okCount} | Divergências: ${s.divergentCount} | Não conferidas: ${s.notCheckedCount} | Erros: ${s.errorCount} | Repetidas: ${s.duplicateCount}`,
    `Diferença IBS (itens): ${differences.ibs}`,
    `Diferença CBS (itens): ${differences.cbs}`,
  ];
  if (s.omittedOccurrences > 0) {
    lines.push(`Atenção: ${describeBatchOmission(s.omittedOccurrences, report.occurrenceLimit)}`);
  }
  return `${lines.join("\n")}\n`;
}
