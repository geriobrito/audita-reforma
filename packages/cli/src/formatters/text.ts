import {
  ACTION_GUIDANCE,
  createLegalBasisRegistry,
  describeBatchImpact,
  describeCauseImpact,
  describeFindingComparison,
  describeRejection,
  getNoticeKind,
  groupByCause,
  isOtherDocumentError,
  joinInParts,
} from "@audita-reforma/core";
import type {
  AppliedConfirmation,
  AuditNotice,
  FindingCause,
  LegalBasisRegistry,
} from "@audita-reforma/core";
import type { BatchAuditReport, BatchInvoiceReport } from "../types.js";
import {
  describeBatchOmission,
  describeConfirmation,
  describeDuplicateInvoice,
  describeInvoiceOmission,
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

/** Achados da nota, com os avisos à parte: eles não são divergência. */
function describeFindingCounts({ findingsCount, warningsCount = 0 }: BatchInvoiceReport): string {
  const errorsCount = findingsCount - warningsCount;
  if (warningsCount === 0) {
    return `Divergências (${errorsCount})`;
  }
  return errorsCount === 0
    ? `Avisos (${warningsCount})`
    : `Divergências (${errorsCount}) e avisos (${warningsCount})`;
}

/** Uma causa, com todos os campos que ela atinge e o que ficou sem conferir por causa dela. */
function* generateCauseLines(
  cause: FindingCause,
  invoice: BatchInvoiceReport,
  registry: LegalBasisRegistry,
): Generator<string, void, undefined> {
  const title = cause.title !== null ? ` — ${cause.title}` : "";
  const place = describePlace(cause.itemNumber, invoice.documentType, "Total da NF-e");
  yield `    Causa ${cause.number}${title} | ${place} | ${cause.severity === "error" ? "erro" : "aviso"}`;
  yield `      ${describeCauseImpact(cause, invoice.omittedOccurrences)}`;
  for (const finding of cause.findings) {
    const { expectedLabel, expected, found, difference } = describeFindingComparison(finding);
    yield `      - [${finding.ruleCode}] Campo: ${finding.field}`;
    yield `        Mensagem: ${finding.message}`;
    if (finding.rejection !== undefined) {
      yield `        Rejeição prevista: ${describeRejection(finding.rejection)}`;
    }
    yield `        ${expectedLabel}: ${expected} | Encontrado: ${found} | Diferença: ${difference}`;
    yield `        O que fazer: ${finding.action}`;
    yield `        Fundamentação: ${registry.register(finding.ruleCode, finding.legalBasis)}`;
  }
  for (const notice of cause.notices) {
    const label = getNoticeKind(notice) === "warning" ? "Aviso" : "Não conferido";
    yield `      - ${label} (${notice.group}): ${notice.message}`;
    yield `        O que fazer: ${notice.action}`;
  }
}

/** Avisos e, à parte, o que não foi conferido: só o que não tem ligação com uma causa. */
function* generateNoticeLines(
  invoice: BatchInvoiceReport,
  otherNotices: readonly AuditNotice[],
): Generator<string, void, undefined> {
  const { notices, noticesCount, warningNoticesCount = 0, warningsCount = 0 } = invoice;
  const blocks = [
    {
      kind: "warning",
      // Os achados que são aviso já vieram antes, por causa.
      title: warningsCount > 0 ? "Outros avisos" : "Avisos",
      total: warningNoticesCount,
    },
    { kind: "unchecked", title: "Não conferido", total: noticesCount - warningNoticesCount },
  ] as const;
  for (const { kind, title, total } of blocks) {
    const isKind = (notice: AuditNotice) => getNoticeKind(notice) === kind;
    const listed = otherNotices.filter(isKind);
    if (listed.length === 0) {
      continue;
    }
    const linkedCount = notices.filter(isKind).length - listed.length;
    yield `  ${title} (${total - linkedCount}):`;
    for (const notice of listed) {
      const place = describePlace(notice.itemNumber, invoice.documentType, "Documento");
      yield `    - ${place} (${notice.group}): ${notice.message}`;
      yield `      O que fazer: ${notice.action}`;
    }
  }
}

const CONTEXT_EFFECTS: Readonly<Record<AppliedConfirmation["effect"], string>> = {
  applied: "resolveu a dúvida desta pergunta",
  conflict: "contradiz a nota, que prevalece",
  no_effect: "não mudou a conferência da nota",
};

/** Respostas do usuário que atingiram a nota, separadas do que veio do XML. */
function* generateConfirmationLines({
  confirmations = [],
}: BatchInvoiceReport): Generator<string, void, undefined> {
  if (confirmations.length === 0) {
    return;
  }
  yield `  Confirmado pelo usuário (${confirmations.length}):`;
  for (const confirmation of confirmations) {
    yield `    - ${describeConfirmation(confirmation)}`;
    yield `      Efeito: ${CONTEXT_EFFECTS[confirmation.effect]}`;
  }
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

  yield* generateConfirmationLines(invoice);

  const { causes, otherNotices } = groupByCause(invoice);
  if (causes.length > 0) {
    // Com o detalhe cortado, o número de causas da nota inteira não é conhecido.
    const causeCount =
      invoice.omittedOccurrences > 0
        ? ""
        : `, em ${causes.length} ${causes.length === 1 ? "causa" : "causas"}`;
    yield `  ${describeFindingCounts(invoice)}${causeCount}:`;
    for (const cause of causes) {
      yield* generateCauseLines(cause, invoice, registry);
    }
  }

  yield* generateNoticeLines(invoice, otherNotices);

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
