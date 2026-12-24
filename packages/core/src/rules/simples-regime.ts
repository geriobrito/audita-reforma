import type { IsoDate } from "@audita-reforma/dados";
import { toCalendarDate } from "../calendar-date.js";
import type { ParsedNfeDocumentMeta } from "../types.js";
import { isInPostponedPeriod } from "./postponement.js";

/**
 * NF-e do optante pelo Simples Nacional: Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 1º, II, na
 * redação do Ato Conjunto RFB/CGIBS nº 7/2026. A data vale por fato gerador, que a nota não prova.
 */
export const SIMPLES_MANDATORY_DATE = "2027-03-01";

/**
 * Situação que a nota declara (CRT e tpRegimeIBSCBS, NT 2026.005 v1.01, itens 2.1 e 2.3). O
 * cadastro do Simples Nacional não é consultado.
 */
export type SimplesModality =
  /** CRT 1, sem tpRegimeIBSCBS. */
  | "pure"
  /** CRT 2, sem tpRegimeIBSCBS: IBS no regime regular e CBS no Simples. */
  | "excess"
  /** CRT 1 ou 2, com tpRegimeIBSCBS 1: regime regular do IBS e da CBS. */
  | "hybrid"
  /** CRT 3 com opção pendente (tpRegimeIBSCBS 2, 3 e 4). */
  | "pendingPure"
  | "pendingExcess"
  | "pendingHybrid"
  | "mei"
  | "regular"
  /** CRT válido com tpRegimeIBSCBS que não combina com ele ou fora do domínio. */
  | "inconsistent"
  /** CRT ausente ou inválido. */
  | "unknown";

const MODALITIES: Readonly<Record<string, SimplesModality>> = {
  "1": "pure",
  "2": "excess",
  "3": "regular",
  "4": "mei",
  "1/1": "hybrid",
  "2/1": "hybrid",
  "3/2": "pendingPure",
  "3/3": "pendingExcess",
  "3/4": "pendingHybrid",
};

export function getSimplesModality({ issuer }: ParsedNfeDocumentMeta): SimplesModality {
  const taxRegimeCode = issuer?.taxRegimeCode ?? "";
  const regimeType = issuer?.ibsCbsRegimeType ?? null;
  if (!/^[1-4]$/.test(taxRegimeCode)) {
    return "unknown";
  }
  const key = regimeType === null ? taxRegimeCode : `${taxRegimeCode}/${regimeType}`;
  // hasOwn: o valor vem do XML e não pode alcançar propriedades herdadas.
  return Object.hasOwn(MODALITIES, key) ? MODALITIES[key]! : "inconsistent";
}

/**
 * Posição da nota em relação ao início da obrigação da NF-e do Simples. `uncertain`: a emissão e
 * outra data da nota ficam em lados diferentes de 01/03/2027, e nenhuma delas prova o fato gerador.
 */
export type SimplesPeriod = "noDate" | "before2027" | "postponed" | "uncertain" | "inForce";

/** Datas da operação, além da emissão, que podem indicar outro momento do fato gerador. */
export function listOperationDates(
  document: ParsedNfeDocumentMeta,
): ReadonlyArray<{ readonly label: string; readonly date: IsoDate }> {
  return [
    { label: "saída ou entrada (dhSaiEnt)", date: toCalendarDate(document.movedAt ?? null) },
    {
      label: "previsão de entrega (dPrevEntrega)",
      date: toCalendarDate(document.expectedDeliveryAt ?? null),
    },
  ].flatMap(({ label, date }) => (date === null ? [] : [{ label, date }]));
}

const isMandatoryAt = (date: IsoDate): boolean => date >= SIMPLES_MANDATORY_DATE;

export function getSimplesPeriod(document: ParsedNfeDocumentMeta): SimplesPeriod {
  const issuedAt = toCalendarDate(document.issuedAt);
  if (issuedAt === null) {
    return "noDate";
  }
  if (listOperationDates(document).some(({ date }) => isMandatoryAt(date) !== isMandatoryAt(issuedAt))) {
    return "uncertain";
  }
  if (isMandatoryAt(issuedAt)) {
    return "inForce";
  }
  return isInPostponedPeriod(issuedAt) ? "postponed" : "before2027";
}

/** Nota normal: a tabela da NT 2026.005 (item 2.3) trata do fornecimento. */
export function isOrdinarySupply({ issuePurpose }: ParsedNfeDocumentMeta): boolean {
  return issuePurpose === "1";
}

/**
 * O emitente declara o Simples Nacional sem regime regular, e gIBSCBS não cabe na nota. O conteúdo
 * dele não é conferido: corrigir a alíquota ou o valor contrariaria a orientação de retirá-lo.
 */
export function isRegularGroupMisplaced(document: ParsedNfeDocumentMeta): boolean {
  return (
    getSimplesModality(document) === "pure" &&
    getSimplesPeriod(document) === "inForce" &&
    isOrdinarySupply(document)
  );
}
