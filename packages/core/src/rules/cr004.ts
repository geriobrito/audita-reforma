import { calculateExpectedTaxCents } from "../money.js";
import type {
  AuditFinding,
  AuditNotice,
  ParsedNfeDocumentMeta,
  ParsedNfeItem,
} from "../types.js";
import { evaluateDeferral, evaluateRefund } from "./deferral-refund.js";
import { evaluateRateReduction } from "./rate-reduction.js";
import {
  TOLERANCE_CENTS,
  buildTaxSliceContext,
  createTaxValueFinding,
  isCbsRecalculated,
} from "./tax-slice.js";

export interface Cr004Evaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
  /** vCBS recalculado; null quando não há como recalculá-lo. */
  readonly recalculatedCents: number | null;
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
    return { findings: [], notices: [], recalculatedCents: null };
  }

  // Não gera achado falso em regimes especiais de CBS ainda fora do escopo do núcleo
  if (!isCbsRecalculated(details)) {
    return { findings: [], notices: [], recalculatedCents: null };
  }

  const cbs = details.cbs;
  const context = buildTaxSliceContext(item, "gCBS", document);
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
    return { findings, notices: refund.notices, recalculatedCents: null };
  }

  const expectedCbsCents = calculateExpectedTaxCents({
    baseCents: details.baseCents,
    baseReductionCents: details.baseReductionCbsCents,
    effectiveRateScale4: reduction.expectedRateScale4,
    deferralCents: deferral.deferralCents,
    refundCents: refund.refundCents,
  });

  if (Math.abs(cbs.valueCents - expectedCbsCents) > TOLERANCE_CENTS) {
    findings.push(
      createTaxValueFinding(
        context,
        "vCBS",
        "da CBS",
        { expected: expectedCbsCents, found: cbs.valueCents },
        {
          slice: cbs,
          baseCents: details.baseCents,
          baseReductionCents: details.baseReductionCbsCents,
          hasDeferral: deferral.deferralCents > 0,
        },
      ),
    );
  }

  return { findings, notices: refund.notices, recalculatedCents: expectedCbsCents };
}
