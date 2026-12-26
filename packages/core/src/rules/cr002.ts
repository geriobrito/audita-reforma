import { findClassTrib, findCst, isValidAtDate } from "@audita-reforma/dados";
import type { IsoDate } from "@audita-reforma/dados";
import type { AuditFinding, ParsedNfeItem } from "../types.js";
import { describeCode, quoteCode } from "../xml/official-format.js";
import { FINDING_ACTIONS } from "./actions.js";
import { buildCr002LegalBasis } from "./legal-basis.js";
import { createFinding } from "./registry/create.js";
import { ntRule } from "./registry/nt-rules.js";
import { sefazRejection } from "./registry/rejections.js";

/** Por que o código fora de vigência é aviso, na NF-e e na NFS-e. */
export const OUT_OF_VALIDITY_REASON =
  "É aviso, e não erro, porque a tabela oficial traz as datas, mas não foi localizada regra de rejeição para código fora delas.";

/**
 * CR002 — Verifica se o CST informado existe na tabela oficial de @audita-reforma/dados
 * e se estava vigente na data de emissão da nota (dhEmi).
 */
export function evaluateCr002(
  item: ParsedNfeItem,
  issuedAt: IsoDate | null,
): readonly AuditFinding[] {
  if (!item.ibsCbs) {
    return [];
  }

  const { cst, cClassTrib } = item.ibsCbs;
  const classTrib = cClassTrib !== null ? findClassTrib(cClassTrib) : undefined;
  if (cst === null) {
    return [
      createFinding("CR002.missing", {
        issuedAt,
        itemNumber: item.itemNumber,
        field: "IBSCBS.CST",
        message: `Item ${item.itemNumber}: campo CST ausente dentro do grupo IBSCBS.`,
        expected: "CST de 3 dígitos constante da tabela oficial",
        found: "ausente",
        legalBasis: buildCr002LegalBasis(),
        action: FINDING_ACTIONS.chooseCst(classTrib),
      }),
    ];
  }

  const cstEntry = findCst(cst);
  if (!cstEntry) {
    return [
      createFinding("CR002.unknown", {
        issuedAt,
        itemNumber: item.itemNumber,
        field: "IBSCBS.CST",
        message: `Item ${item.itemNumber}: CST ${quoteCode("CST", cst)} não existe na tabela oficial de IBS/CBS.`,
        expected: "CST constante da tabela oficial (IT 2025.002 v1.80)",
        found: describeCode("CST", cst),
        legalBasis: buildCr002LegalBasis(),
        action: FINDING_ACTIONS.chooseCst(classTrib),
        rejection: sefazRejection(ntRule("UB13-10"), issuedAt),
      }),
    ];
  }

  if (issuedAt !== null && !isValidAtDate(cstEntry.validity, issuedAt)) {
    const startLabel = cstEntry.validity.start ?? "sem início";
    const endLabel = cstEntry.validity.end ?? "sem término";
    return [
      createFinding("CR002.expired", {
        issuedAt,
        itemNumber: item.itemNumber,
        field: "IBSCBS.CST",
        message: `Item ${item.itemNumber}: CST "${cst}" estava fora de vigência na data de emissão ${issuedAt} (vigência oficial: ${startLabel} a ${endLabel}). ${OUT_OF_VALIDITY_REASON}`,
        expected: `CST vigente em ${issuedAt}`,
        found: `${cst} (vigência ${startLabel} a ${endLabel})`,
        legalBasis: buildCr002LegalBasis(),
        action: FINDING_ACTIONS.outOfValidity("CST", issuedAt),
      }),
    ];
  }

  return [];
}
