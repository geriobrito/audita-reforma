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

function describeNotices(count: number): string {
  return `${count} ${count === 1 ? "aviso" : "avisos"} do que não foi conferido`;
}

/** Frase do topo do detalhe. Usa os totais da nota, que incluem as ocorrências sem detalhe. */
export function describeInvoiceStatus(invoice: BatchInvoiceReport): string {
  const { status, error, findingsCount, noticesCount } = invoice;
  if (error !== null) {
    return error.message;
  }
  if (status === "divergencias") {
    const findings = `${findingsCount} ${findingsCount === 1 ? "divergência" : "divergências"}`;
    return noticesCount > 0 ? `${findings} e ${describeNotices(noticesCount)}.` : `${findings}.`;
  }
  return noticesCount > 0
    ? `Nenhuma divergência encontrada, mas há ${describeNotices(noticesCount)}.`
    : "Nenhuma divergência nem aviso nas regras conferidas.";
}
