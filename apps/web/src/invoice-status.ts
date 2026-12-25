import type { BatchInvoiceReport, InvoiceAuditStatus } from "@audita-reforma/core";

export const STATUS_SYMBOL: Readonly<Record<InvoiceAuditStatus, string>> = {
  ok: "✓",
  divergencias: "!",
  nao_conferido: "i",
  erro: "×",
};

export const STATUS_TITLE: Readonly<Record<InvoiceAuditStatus, string>> = {
  ok: "Nota conforme",
  divergencias: "Nota com divergência",
  nao_conferido: "Nota não conferida",
  erro: "Arquivo não conferido",
};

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

/** "A", "A e B" ou "A, B e C". */
function join(parts: readonly string[]): string {
  return parts.length < 2
    ? (parts[0] ?? "")
    : `${parts.slice(0, -1).join(", ")} e ${parts.at(-1)}`;
}

/** Frase do topo do detalhe. Usa os totais da nota, que incluem as ocorrências sem detalhe. */
export function describeInvoiceStatus(invoice: BatchInvoiceReport): string {
  const { status, error, noticesCount } = invoice;
  if (error !== null) {
    return error.message;
  }
  const { errors, warnings } = countFindings(invoice);
  const notices = [
    ...(warnings > 0 ? [`${describeWarnings(warnings)} de códigos que não combinam`] : []),
    ...(noticesCount > 0 ? [`${describeWarnings(noticesCount)} do que não foi conferido`] : []),
  ];
  if (status === "divergencias") {
    return `${join([describeDivergences(errors), ...notices])}.`;
  }
  return notices.length > 0
    ? `Nenhuma divergência encontrada, mas há ${join(notices)}.`
    : "Nenhuma divergência nem aviso nas regras conferidas.";
}
