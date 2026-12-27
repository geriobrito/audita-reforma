import { formatStatusLabel } from "@audita-reforma/core";
import type { BatchInvoiceReport, InvoiceAuditStatus } from "@audita-reforma/core";

export const STATUS_SYMBOL: Readonly<Record<InvoiceAuditStatus, string>> = {
  ok: "✓",
  divergencias: "!",
  nao_conferido: "i",
  erro: "×",
};

const STATUS_TITLE: Readonly<Record<InvoiceAuditStatus, string>> = {
  ok: "Nota conforme",
  divergencias: "Nota com divergência",
  nao_conferido: "Nota não conferida",
  erro: "Arquivo não conferido",
};

/** Avisos NOT_CHECKED da nota: os que são aviso e, à parte, o que não foi conferido. */
function countNotices({ noticesCount, warningNoticesCount = 0 }: BatchInvoiceReport) {
  return { warnings: warningNoticesCount, unchecked: noticesCount - warningNoticesCount };
}

/** Sem divergência nem nada por conferir, a nota só tem avisos. A situação continua nao_conferido. */
const hasOnlyWarnings = (invoice: BatchInvoiceReport): boolean =>
  invoice.status === "nao_conferido" && countNotices(invoice).unchecked === 0;

/** Título do detalhe. */
export function getStatusTitle(invoice: BatchInvoiceReport): string {
  return hasOnlyWarnings(invoice) ? "Nota com aviso" : STATUS_TITLE[invoice.status];
}

/** Texto do selo na lista de notas. */
export function getStatusBadge(invoice: BatchInvoiceReport): string {
  return hasOnlyWarnings(invoice) ? "COM AVISO" : formatStatusLabel(invoice.status);
}

/** Achados da nota: divergências e, à parte, os que são aviso. */
export function countFindings({
  findingsCount,
  warningsCount = 0,
}: Pick<BatchInvoiceReport, "findingsCount" | "warningsCount">) {
  return { errors: findingsCount - warningsCount, warnings: warningsCount };
}

export const describeDivergences = (count: number): string =>
  `${count} ${count === 1 ? "divergência" : "divergências"}`;

export const describeWarnings = (count: number): string =>
  `${count} ${count === 1 ? "aviso" : "avisos"}`;

const describeUnchecked = (count: number): string =>
  `${count} ${count === 1 ? "parte não conferida" : "partes não conferidas"}`;

/** Ocorrências da nota: divergências, avisos e partes não conferidas, sem as que não existem. */
export function describeOccurrences(invoice: BatchInvoiceReport): readonly string[] {
  const { errors, warnings } = countFindings(invoice);
  const notices = countNotices(invoice);
  const allWarnings = warnings + notices.warnings;
  return [
    ...(errors > 0 ? [describeDivergences(errors)] : []),
    ...(allWarnings > 0 ? [describeWarnings(allWarnings)] : []),
    ...(notices.unchecked > 0 ? [describeUnchecked(notices.unchecked)] : []),
  ];
}

/** "A", "A e B" ou "A, B e C". */
function join(parts: readonly string[]): string {
  return parts.length < 2
    ? (parts[0] ?? "")
    : `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}`;
}

/** Frase do topo do detalhe. Usa os totais da nota, que incluem as ocorrências sem detalhe. */
export function describeInvoiceStatus(invoice: BatchInvoiceReport): string {
  const { status, error } = invoice;
  if (error !== null) {
    return error.message;
  }
  const occurrences = describeOccurrences(invoice);
  if (status === "divergencias") {
    return `${join(occurrences)}.`;
  }
  return occurrences.length > 0
    ? `Nenhuma divergência encontrada, mas há ${join(occurrences)}.`
    : "Nenhuma divergência nem aviso nas regras conferidas.";
}
