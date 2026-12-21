import {
  calculateEffectiveRateScale4,
  calculateExpectedTaxCents,
  formatCentsBrl,
  formatRateScale4Percent,
} from "../money.js";
import type { AuditFinding, ParsedNfeItem } from "../types.js";
import { buildCr004LegalBasis } from "./legal-basis.js";

const TOLERANCE_CENTS = 1;

/**
 * CR004 — Recalcula a alíquota efetiva da CBS (a partir da nominal, pRedAliq e pRedutor de
 * compra governamental) e o valor de vCBS do item, apontando divergência de pAliqEfet ou
 * divergência de vCBS acima da tolerância de 1 centavo.
 */
export function evaluateCr004(
  item: ParsedNfeItem,
  govPurchaseReductionScale4: number,
): readonly AuditFinding[] {
  const details = item.ibsCbs?.details;
  if (!details) {
    return [];
  }

  // Não gera achado falso em regimes especiais de CBS ainda fora do escopo do núcleo
  if (details.hasCbsAlcZfm || details.hasCbsTransition408) {
    return [];
  }

  const findings: AuditFinding[] = [];
  const cbs = details.cbs;
  const reductionScale4 = cbs.reduction?.reductionRateScale4 ?? 0;
  const expectedEffectiveRate = calculateEffectiveRateScale4(
    cbs.nominalRateScale4,
    reductionScale4,
    govPurchaseReductionScale4,
  );

  if (cbs.reduction && cbs.reduction.effectiveRateScale4 !== expectedEffectiveRate) {
    findings.push({
      ruleCode: "CR004",
      severity: "error",
      itemNumber: item.itemNumber,
      field: "IBSCBS.gIBSCBS.gCBS.gRed.pAliqEfet",
      message: `Item ${item.itemNumber}: alíquota efetiva da CBS (${formatRateScale4Percent(cbs.reduction.effectiveRateScale4)}) diverge da recalculada (${formatRateScale4Percent(expectedEffectiveRate)}).`,
      expected: formatRateScale4Percent(expectedEffectiveRate),
      found: formatRateScale4Percent(cbs.reduction.effectiveRateScale4),
      legalBasis: buildCr004LegalBasis(),
    });
  }

  const expectedCbsCents = calculateExpectedTaxCents({
    baseCents: details.baseCents,
    baseReductionCents: details.baseReductionCbsCents,
    effectiveRateScale4: expectedEffectiveRate,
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
