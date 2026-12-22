import { calculateExpectedTaxCents, formatCentsBrl } from "../money.js";
import type { AuditFinding, ParsedNfeDocumentMeta, ParsedNfeItem } from "../types.js";
import { buildCr004LegalBasis } from "./legal-basis.js";
import { evaluateRateReduction } from "./rate-reduction.js";
import { TOLERANCE_CENTS, buildTaxSliceContext } from "./tax-slice.js";

/**
 * CR004 — Confere a redução de alíquota da CBS contra a tabela oficial (gRed e pRedAliq),
 * recalcula a alíquota efetiva e o valor de vCBS do item com a redução oficial, e aponta
 * divergência de vCBS acima da tolerância de 1 centavo.
 */
export function evaluateCr004(
  item: ParsedNfeItem,
  document: ParsedNfeDocumentMeta,
): readonly AuditFinding[] {
  const details = item.ibsCbs?.details;
  if (!details) {
    return [];
  }

  // Não gera achado falso em regimes especiais de CBS ainda fora do escopo do núcleo
  if (details.hasCbsAlcZfm || details.hasCbsTransition408) {
    return [];
  }

  const cbs = details.cbs;
  const reduction = evaluateRateReduction(
    buildTaxSliceContext(item, "gCBS"),
    cbs,
    document.govPurchase,
  );
  const findings: AuditFinding[] = [...reduction.findings];

  const expectedCbsCents = calculateExpectedTaxCents({
    baseCents: details.baseCents,
    baseReductionCents: details.baseReductionCbsCents,
    effectiveRateScale4: reduction.expectedRateScale4,
    deferralCents: cbs.deferral?.deferralCents ?? 0,
    refundCents: cbs.refund?.refundCents ?? 0,
  });

  const diffCents = cbs.valueCents - expectedCbsCents;
  if (Math.abs(diffCents) > TOLERANCE_CENTS) {
    findings.push({
      ruleCode: "CR004",
      severity: "error",
      itemNumber: item.itemNumber,
      field: "IBSCBS.gIBSCBS.gCBS.vCBS",
      message: `Item ${item.itemNumber}: valor da CBS (${formatCentsBrl(cbs.valueCents)}) diverge do recalculado (${formatCentsBrl(expectedCbsCents)}) em ${formatCentsBrl(Math.abs(diffCents))}, acima da tolerância de R$ 0,01.`,
      expected: formatCentsBrl(expectedCbsCents),
      found: formatCentsBrl(cbs.valueCents),
      expectedCents: expectedCbsCents,
      foundCents: cbs.valueCents,
      differenceCents: diffCents,
      legalBasis: buildCr004LegalBasis(),
    });
  }

  return findings;
}
