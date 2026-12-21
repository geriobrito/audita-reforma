import type { LegalBasis } from "@audita-reforma/core";
import type { InvoiceAuditStatus } from "../types.js";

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
