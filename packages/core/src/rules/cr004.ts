import { calculateExpectedTaxCents, formatCentsBrl } from "../money.js";
import type {
  AuditFinding,
  AuditNotice,
  ParsedNfeDocumentMeta,
  ParsedNfeItem,
} from "../types.js";
import { evaluateDeferral, evaluateRefund } from "./deferral-refund.js";
import { buildCr004LegalBasis } from "./legal-basis.js";
import { evaluateRateReduction } from "./rate-reduction.js";
import { TOLERANCE_CENTS, buildTaxSliceContext } from "./tax-slice.js";

export interface Cr004Evaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
}

/**
 * CR004 — Confere redução de alíquota (gRed), diferimento (gDif) e devolução (gDevTrib) da CBS
 * contra as tabelas oficiais e a NT, recalcula vCBS do item com os valores corretos e aponta
 * divergência acima da tolerância de 1 centavo.
 */
export function evaluateCr004(
  item: ParsedNfeItem,
  document: ParsedNfeDocumentMeta,
): Cr004Evaluation {
  const details = item.ibsCbs?.details;
  if (!details) {
    return { findings: [], notices: [] };
  }

  // Não gera achado falso em regimes especiais de CBS ainda fora do escopo do núcleo
  if (details.hasCbsAlcZfm || details.hasCbsTransition408) {
    return { findings: [], notices: [] };
  }

  const cbs = details.cbs;
  const context = buildTaxSliceContext(item, "gCBS");
  const reduction = evaluateRateReduction(context, cbs, document.govPurchase);
  const deferral = evaluateDeferral(
    context,
    cbs,
    details.baseCents,
    reduction.expectedRateScale4,
  );
  const refund = evaluateRefund(context, cbs, document.issuedAt);
  const findings: AuditFinding[] = [
    ...reduction.findings,
    ...deferral.findings,
    ...refund.findings,
  ];

  if (deferral.deferralCents === null) {
    return { findings, notices: refund.notices };
  }

  const expectedCbsCents = calculateExpectedTaxCents({
    baseCents: details.baseCents,
    baseReductionCents: details.baseReductionCbsCents,
    effectiveRateScale4: reduction.expectedRateScale4,
    deferralCents: deferral.deferralCents,
    refundCents: refund.refundCents,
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

  return { findings, notices: refund.notices };
}
