import { formatCentsBrl, sumCentsSafe } from "../../money.js";
import type { AuditFinding, ParsedNfseContent } from "../../types.js";
import { createFinding } from "../registry/create.js";
import { annexRejection } from "../registry/rejections.js";
import { TOLERANCE_CENTS } from "../tax-slice.js";
import { NFSE_FINDING_ACTIONS } from "./actions.js";
import { buildCr106LegalBasis } from "./legal-basis.js";
import type { NfseLayout } from "./legal-basis.js";

function createTotalFinding(
  id: "CR106.vIBSTot" | "CR106.vTotNF",
  layout: NfseLayout,
  rule: string,
  field: string,
  describe: (found: string, expected: string) => string,
  cents: { readonly expected: number; readonly found: number },
  action: string,
): AuditFinding {
  const expected = formatCentsBrl(cents.expected);
  const found = formatCentsBrl(cents.found);
  return createFinding(id, {
    itemNumber: null,
    field,
    message: describe(found, expected),
    expected,
    found,
    expectedCents: cents.expected,
    foundCents: cents.found,
    differenceCents: cents.found - cents.expected,
    legalBasis: buildCr106LegalBasis(layout, `regra ${rule}`),
    action,
    rejection: annexRejection(rule),
  });
}

/**
 * CR106 — Soma do IBS e total da nota. Em 2026, o total (vTotNF) é igual ao valor líquido, porque o
 * IBS e a CBS ainda não são somados a ele. A diferença no total da nota é aviso, porque só o Anexo I
 * a prevê.
 */
export function evaluateCr106(
  { taxes, totalCents, amounts }: ParsedNfseContent,
  layout: NfseLayout,
): readonly AuditFinding[] {
  const findings: AuditFinding[] = [];
  if (taxes !== null) {
    const expected = sumCentsSafe([taxes.ibsUf.valueCents, taxes.ibsMun.valueCents], "vIBSTot");
    const found = taxes.ibsTotalCents;
    if (Math.abs(found - expected) > TOLERANCE_CENTS) {
      findings.push(
        createTotalFinding(
          "CR106.vIBSTot",
          layout,
          "E1556",
          "IBSCBS.totCIBS.gIBS.vIBSTot",
          (foundText, expectedText) =>
            `Total do IBS (${foundText}) diverge da soma do IBS estadual com o municipal (${expectedText}), acima da tolerância de R$ 0,01.`,
          { expected, found },
          NFSE_FINDING_ACTIONS.wrongIbsTotal(expected),
        ),
      );
    }
  }
  if (totalCents !== null && totalCents !== amounts.netCents) {
    findings.push(
      createTotalFinding(
        "CR106.vTotNF",
        layout,
        "E1555",
        "IBSCBS.totCIBS.vTotNF",
        (foundText, expectedText) =>
          `Total da nota (${foundText}) diferente do valor líquido (${expectedText}). Em 2026, o IBS e a CBS ainda não são somados ao total. É aviso, e não erro, porque só o Anexo I da NFS-e prevê essa igualdade: não foi localizada lei que a exija.`,
        { expected: amounts.netCents, found: totalCents },
        NFSE_FINDING_ACTIONS.wrongNoteTotal(amounts.netCents),
      ),
    );
  }
  return findings;
}
