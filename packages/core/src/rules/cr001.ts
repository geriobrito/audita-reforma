import { findCst } from "@audita-reforma/dados";
import type { AuditFinding, ParsedNfeItem } from "../types.js";
import { buildCr001LegalBasis } from "./legal-basis.js";

/**
 * CR001 — Verifica a presença do grupo IBSCBS no item (e do subgrupo gIBSCBS quando o CST
 * oficial exige tributação regular e não há grupo especial alternativo).
 */
export function evaluateCr001(item: ParsedNfeItem): readonly AuditFinding[] {
  if (!item.ibsCbs) {
    return [
      {
        ruleCode: "CR001",
        severity: "error",
        itemNumber: item.itemNumber,
        field: "IBSCBS",
        message: `Item ${item.itemNumber}: grupo IBSCBS ausente no XML da NF-e.`,
        expected: "Grupo <IBSCBS> preenchido",
        found: "ausente",
        legalBasis: buildCr001LegalBasis(),
      },
    ];
  }

  if (!item.ibsCbs.details && item.ibsCbs.cst !== null) {
    const cstEntry = findCst(item.ibsCbs.cst);
    const hasAlternativeGroup = item.ibsCbs.specialGroups.some(
      (group) =>
        group === "gIBSCBSMono" ||
        group === "gTransfCred" ||
        group === "gAjusteCompet" ||
        group === "gTribSN",
    );

    if (cstEntry?.flags.requiresTaxation && !hasAlternativeGroup) {
      return [
        {
          ruleCode: "CR001",
          severity: "error",
          itemNumber: item.itemNumber,
          field: "IBSCBS.gIBSCBS",
          message: `Item ${item.itemNumber}: subgrupo gIBSCBS ausente, embora o CST ${cstEntry.code} (${cstEntry.description}) exija tributação de IBS/CBS.`,
          expected: "Subgrupo <gIBSCBS> preenchido",
          found: "ausente",
          legalBasis: buildCr001LegalBasis(),
        },
      ];
    }
  }

  return [];
}
