import { findClassTrib, findCst } from "@audita-reforma/dados";
import type { ClassTribEntry, CstEntry } from "@audita-reforma/dados";
import type { AuditFinding, LegalBasis, ParsedNfeItem } from "../types.js";
import { buildCr004LegalBasis, buildCr005LegalBasis } from "./legal-basis.js";
import type { RuleTableReference } from "./legal-basis.js";

/** Tolerância da NT 2025.002 para valores recalculados: R$ 0,01 a mais ou a menos. */
export const TOLERANCE_CENTS = 1;

export type TaxSliceName = "gIBSUF" | "gIBSMun" | "gCBS";

/** Regra de validação da NT 2025.002 v1.61 e código da rejeição correspondente. */
export interface NtValidation {
  readonly rejection: string;
  readonly rule: string;
}

const SLICE_LABELS: Record<TaxSliceName, string> = {
  gIBSUF: "do IBS UF",
  gIBSMun: "do IBS Municipal",
  gCBS: "da CBS",
};

/** Tributo do item em conferência, com as entradas das tabelas oficiais que se aplicam a ele. */
export interface TaxSliceContext {
  readonly itemNumber: number;
  readonly name: TaxSliceName;
  /** Nome do tributo com a preposição, para compor mensagens: "da CBS", "do IBS UF". */
  readonly ofTax: string;
  /** null quando o CST não existe na tabela oficial (apontado pela CR002). */
  readonly cst: CstEntry | null;
  /** null quando o cClassTrib não existe ou não pertence ao CST do item (apontado pela CR003). */
  readonly classTrib: ClassTribEntry | null;
}

export function buildTaxSliceContext(item: ParsedNfeItem, name: TaxSliceName): TaxSliceContext {
  const cstCode = item.ibsCbs?.cst ?? null;
  const classTribCode = item.ibsCbs?.cClassTrib ?? null;
  const cst = cstCode !== null ? (findCst(cstCode) ?? null) : null;
  const classTrib = classTribCode !== null ? (findClassTrib(classTribCode) ?? null) : null;
  return {
    itemNumber: item.itemNumber,
    name,
    ofTax: SLICE_LABELS[name],
    cst,
    classTrib: cst !== null && classTrib?.cst === cst.code ? classTrib : null,
  };
}

export function describeRejection(validation: NtValidation): string {
  return `Seria rejeitada hoje pela SEFAZ: rejeição ${validation.rejection} (NT 2025.002 v1.61, regra ${validation.rule}).`;
}

function buildSliceLegalBasis(name: TaxSliceName, reference: RuleTableReference): LegalBasis {
  return name === "gCBS" ? buildCr004LegalBasis(reference) : buildCr005LegalBasis(reference);
}

/** Monta um achado da CR004 (CBS) ou da CR005 (IBS) sobre um campo do tributo. */
export function createSliceFinding(
  context: TaxSliceContext,
  validation: NtValidation,
  detail: {
    readonly field: string;
    readonly problem: string;
    readonly expected: string;
    readonly found: string;
    readonly reference?: RuleTableReference;
    readonly cents?: { readonly expected: number; readonly found: number };
  },
): AuditFinding {
  return {
    ruleCode: context.name === "gCBS" ? "CR004" : "CR005",
    severity: "error",
    itemNumber: context.itemNumber,
    field: `IBSCBS.gIBSCBS.${context.name}.${detail.field}`,
    message: `Item ${context.itemNumber}: ${detail.problem} ${describeRejection(validation)}`,
    expected: detail.expected,
    found: detail.found,
    ...(detail.cents
      ? {
          expectedCents: detail.cents.expected,
          foundCents: detail.cents.found,
          differenceCents: detail.cents.found - detail.cents.expected,
        }
      : {}),
    legalBasis: buildSliceLegalBasis(context.name, detail.reference ?? {}),
  };
}
