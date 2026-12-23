import {
  ACTION_GUIDANCE,
  createLegalBasisRegistry,
  describeBatchImpact,
  isOtherDocumentError,
  joinInParts,
} from "@audita-reforma/core";
import type { LegalBasisRegistry } from "@audita-reforma/core";
import type { BatchAuditReport, BatchInvoiceReport } from "../types.js";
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

/** Item da NF-e em que está a ocorrência. A NFS-e não tem itens: vale para a nota toda. */
function describePlace(
  itemNumber: number | null,
  documentType: BatchInvoiceReport["documentType"],
  wholeDocument: string,
): string {
  if (itemNumber !== null) {
    return `Item ${itemNumber}`;
  }
  return documentType === "NFS-e" ? "NFS-e" : wholeDocument;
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
  if (invoice.documentType === "NFS-e") {
    yield `  Competência     : ${formatIssuedAtPtBr(invoice.competenceDate)}`;
  }
  if (invoice.duplicateOf !== null) {
    yield `  Nota repetida   : ${describeDuplicateInvoice(invoice.duplicateOf)}`;
  }

  if (invoice.error) {
    yield isOtherDocumentError(invoice.error.code)
      ? `  Não conferido: ${invoice.error.message}`
      : `  Erro [${invoice.error.code}]: ${invoice.error.message}`;
    return;
  }

  if (invoice.findings.length > 0) {
    yield `  Divergências (${invoice.findingsCount}):`;
    for (const finding of invoice.findings) {
      const itemLabel = describePlace(finding.itemNumber, invoice.documentType, "Total da NF-e");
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
      yield `      O que fazer: ${finding.action}`;
      yield `      Fundamentação: ${registry.register(finding.ruleCode, finding.legalBasis)}`;
    }
  }

  if (invoice.notices.length > 0) {
    yield `  Avisos — não conferido (${invoice.noticesCount}):`;
    for (const notice of invoice.notices) {
      const itemLabel = describePlace(notice.itemNumber, invoice.documentType, "Documento");
      yield `    - [${notice.code}] ${itemLabel} (${notice.group}): ${notice.message}`;
      yield `      O que fazer: ${notice.action}`;
    }
  }

  if (invoice.omittedOccurrences > 0) {
    yield `  Detalhes omitidos: ${describeInvoiceOmission(invoice.omittedOccurrences, occurrenceLimit)}`;
  }
}

/** Impacto em reais do lote; a líquida sozinha esconderia erros que se compensam. */
function formatImpactLines(report: BatchAuditReport): readonly string[] {
  const impact = describeBatchImpact(report);
  if (impact === null) {
    return [];
  }
  const { rows, headline, explanation, caveats } = impact;
  const netWidth = Math.max("Líquida".length, ...rows.map(({ net }) => net.length));
  const absoluteWidth = Math.max("Absoluta".length, ...rows.map(({ absolute }) => absolute.length));
  const formatRow = (label: string, net: string, absolute: string) =>
    `  ${label.padEnd(5)}  ${net.padStart(netWidth)}  ${absolute.padStart(absoluteWidth)}`;
  return [
    "Impacto das divergências",
    ...(rows.length > 0 ? [formatRow("", "Líquida", "Absoluta")] : []),
    ...rows.map(({ label, net, absolute }) => formatRow(label, net, absolute)),
    headline,
    ...(explanation !== null ? [explanation] : []),
    ...(caveats.length > 0 ? ["O impacto pode estar incompleto:"] : []),
    ...caveats.map((caveat) => `  - ${caveat}`),
    ...(report.summary.duplicateCount > 0
      ? ["Cada chave de acesso entra uma única vez nas diferenças."]
      : []),
  ];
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

  if (report.invoices.some(({ findings, notices }) => findings.length + notices.length > 0)) {
    yield "=".repeat(72);
    yield "O QUE FAZER";
    yield `  ${ACTION_GUIDANCE}`;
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
  const impactLines = formatImpactLines(report);
  yield "=".repeat(72);
  yield "RESUMO FINAL";
  for (const line of impactLines) {
    yield `  ${line}`;
  }
  if (impactLines.length > 0) {
    yield "";
  }
  yield `  Total de notas     : ${s.totalInvoices}`;
  yield `  OK                 : ${s.okCount}`;
  yield `  Com divergências   : ${s.divergentCount}`;
  yield `  Não conferidas     : ${s.notCheckedCount}`;
  yield `  Erros              : ${s.errorCount}`;
  yield `  Repetidas          : ${s.duplicateCount}`;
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
  const lines = [
    `Relatório gravado em: ${outputPath}`,
    ...formatImpactLines(report),
    `Resumo: ${s.totalInvoices} nota(s) | OK: ${s.okCount} | Divergências: ${s.divergentCount} | Não conferidas: ${s.notCheckedCount} | Erros: ${s.errorCount} | Repetidas: ${s.duplicateCount}`,
  ];
  if (s.omittedOccurrences > 0) {
    lines.push(`Atenção: ${describeBatchOmission(s.omittedOccurrences, report.occurrenceLimit)}`);
  }
  return `${lines.join("\n")}\n`;
}
