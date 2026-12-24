import type { IsoDate } from "@audita-reforma/dados";
import { toCalendarDate } from "../calendar-date.js";
import type { ParsedNfeDocumentMeta } from "../types.js";
import { getSimplesPeriod } from "./simples-regime.js";
import type { SimplesPeriod } from "./simples-regime.js";

// Domínios do esquema oficial (PL_010i v1.03, leiauteNFe_v4.00.xsd).
const ISSUE_PURPOSES = /^[1-6]$/;
const TAX_REGIME_CODES = /^[1-4]$/;
const IBS_CBS_REGIME_TYPES = /^[1-4]$/;
const CREDIT_NOTE_TYPES = /^0[1-6]$/;
const DEBIT_NOTE_TYPES = /^0[1-9]$/;

/** Dados da nota que definem se o grupo IBSCBS é exigido, dispensado ou proibido. */
export interface RequirementContext {
  readonly issuedAt: IsoDate | null;
  readonly issuePurpose: string | null;
  readonly creditNoteType: string | null;
  readonly debitNoteType: string | null;
  readonly taxRegimeCode: string | null;
  readonly ibsCbsRegimeType: string | null;
  /** Posição da nota em relação ao início da obrigação da NF-e do Simples Nacional. */
  readonly simplesPeriod: SimplesPeriod;
  readonly document: ParsedNfeDocumentMeta;
}

export function buildContext(document: ParsedNfeDocumentMeta): RequirementContext {
  return {
    issuedAt: toCalendarDate(document.issuedAt),
    issuePurpose: document.issuePurpose ?? null,
    creditNoteType: document.creditNoteType ?? null,
    debitNoteType: document.debitNoteType ?? null,
    taxRegimeCode: document.issuer?.taxRegimeCode ?? null,
    ibsCbsRegimeType: document.issuer?.ibsCbsRegimeType ?? null,
    simplesPeriod: getSimplesPeriod(document),
    document,
  };
}

/** Nomeia as tags ausentes ou fora do domínio que impedem definir a exigência. */
export function findUnusableTags(context: RequirementContext): readonly string[] {
  const isInvalidOptional = (value: string | null, domain: RegExp): boolean =>
    value !== null && !domain.test(value);

  const unusable: string[] = [];
  if (context.issuedAt === null) {
    unusable.push("dhEmi");
  }
  if (context.issuePurpose === null || !ISSUE_PURPOSES.test(context.issuePurpose)) {
    unusable.push("finNFe");
  }
  if (context.taxRegimeCode === null || !TAX_REGIME_CODES.test(context.taxRegimeCode)) {
    unusable.push("CRT");
  }
  if (isInvalidOptional(context.creditNoteType, CREDIT_NOTE_TYPES)) {
    unusable.push("tpNFCredito");
  }
  if (isInvalidOptional(context.debitNoteType, DEBIT_NOTE_TYPES)) {
    unusable.push("tpNFDebito");
  }
  if (isInvalidOptional(context.ibsCbsRegimeType, IBS_CBS_REGIME_TYPES)) {
    unusable.push("tpRegimeIBSCBS");
  }
  return unusable;
}
