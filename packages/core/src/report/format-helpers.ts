import { CONTEXT_QUESTIONS, getAnswerLabel } from "../context/questions.js";
import type { AppliedConfirmation, LegalBasis } from "../types.js";
import type { BatchInvoiceDuplicate, InvoiceAuditStatus } from "./types.js";

/**
 * Formata centavos inteiros (BigInt ou number inteiro) em moeda pt-BR sem usar ponto flutuante.
 */
export function formatBigIntCentsBrl(
  cents: bigint | number,
  options: { readonly showPositiveSign?: boolean } = {},
): string {
  const value = typeof cents === "bigint" ? cents : BigInt(Math.trunc(cents));
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const reais = abs / 100n;
  const centavos = (abs % 100n).toString().padStart(2, "0");

  const reaisStr = reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const sign = negative ? "-" : options.showPositiveSign && value > 0n ? "+" : "";
  return `${sign}R$ ${reaisStr},${centavos}`;
}

/**
 * Formata diferença monetária de forma segura para células de planilha (ex.: "R$ +0,60", "R$ -0,30"),
 * evitando sinal na posição 0 sem perder clareza contábil.
 */
export function formatSignedCentsForCsv(cents: bigint | number): string {
  const value = typeof cents === "bigint" ? cents : BigInt(Math.trunc(cents));
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const reais = abs / 100n;
  const centavos = (abs % 100n).toString().padStart(2, "0");
  const reaisStr = reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const sign = negative ? "-" : value > 0n ? "+" : "";
  return `R$ ${sign}${reaisStr},${centavos}`;
}

export function formatTaxId(taxId: string | null, type: "CNPJ" | "CPF" | null): string {
  if (!taxId) {
    return "-";
  }
  const digits = taxId.replace(/\D/g, "");
  if ((type === "CNPJ" || type === null) && digits.length === 14) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
  }
  if ((type === "CPF" || type === null) && digits.length === 11) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  return taxId;
}

export function formatIssuedAtPtBr(isoDate: string | null): string {
  if (!isoDate) {
    return "-";
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return isoDate;
  }
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatStatusLabel(status: InvoiceAuditStatus): string {
  switch (status) {
    case "ok":
      return "OK";
    case "divergencias":
      return "DIVERGÊNCIAS";
    case "nao_conferido":
      return "NÃO CONFERIDO";
    case "erro":
      return "ERRO";
  }
}

export function formatLegalBasisSummary(basis: LegalBasis): string {
  const articlesSummary = basis.articles.join("; ");
  const tableSuffix = basis.officialTable
    ? ` | Tabela ${basis.officialTable.sourceId} (${basis.officialTable.documentVersion})`
    : "";
  return `${articlesSummary} | ${basis.technicalNote}${tableSuffix}`;
}

export function formatCount(count: number, singular: string, plural: string): string {
  const digits = String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${digits} ${count === 1 ? singular : plural}`;
}

function formatOccurrenceCount(count: number): string {
  return formatCount(count, "ocorrência", "ocorrências");
}

/** Aviso de nota cuja chave de acesso já apareceu em outro arquivo do lote. */
export function describeDuplicateInvoice(duplicate: BatchInvoiceDuplicate): string {
  const base = `Chave de acesso repetida: já consta em ${duplicate.file}. As diferenças desta nota não entram de novo na soma do lote.`;
  return duplicate.hasSameResult
    ? base
    : `${base} Atenção: o resultado da conferência é diferente do daquele arquivo; confira qual dos dois é o autorizado.`;
}

/** Pergunta e resposta do usuário, como ele as viu, para uma nota. */
export function describeConfirmation({ question, answer }: AppliedConfirmation): string {
  return `${CONTEXT_QUESTIONS[question].ask(1)} ${getAnswerLabel(question, answer)}`;
}

const CONFIRMATION_EFFECTS: Readonly<Record<AppliedConfirmation["effect"], string>> = {
  applied: "resolveu a dúvida desta pergunta",
  conflict: "contradiz a nota, que prevalece",
  no_effect: "não mudou a conferência da nota",
};

/** O que a resposta do usuário fez na nota. */
export function describeConfirmationEffect({ effect }: AppliedConfirmation): string {
  return CONFIRMATION_EFFECTS[effect];
}

/** Aviso de nota com achados ou avisos sem detalhe, por causa do limite de ocorrências. */
export function describeInvoiceOmission(omittedOccurrences: number, limit: number): string {
  return `${formatOccurrenceCount(omittedOccurrences)} desta nota sem detalhe: o lote passou do limite de ${formatOccurrenceCount(limit)}. As somas e os contadores consideram todas.`;
}

/** O mesmo aviso, para o resumo do lote. */
export function describeBatchOmission(omittedOccurrences: number, limit: number): string {
  return `${formatOccurrenceCount(omittedOccurrences)} do lote sem detalhe: o relatório detalha até ${formatOccurrenceCount(limit)}, na ordem dos arquivos. As somas e os contadores consideram todas. Para ver todos os detalhes, divida o lote.`;
}
