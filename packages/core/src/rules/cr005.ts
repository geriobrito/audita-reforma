import { findCredPres } from "@audita-reforma/dados";
import {
  calculateEffectiveRateScale4,
  calculateExpectedTaxCents,
  formatCentsBrl,
  formatRateScale4Percent,
} from "../money.js";
import type { AuditFinding, AuditNotice, ParsedNfeItem } from "../types.js";
import { buildCr005LegalBasis } from "./legal-basis.js";

const TOLERANCE_CENTS = 1;

export interface Cr005Evaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
}

/**
 * CR005 — Recalcula alíquotas efetivas e valores de IBS UF, IBS Municipal e vIBS do item
 * (considerando compra governamental e dedução de crédito presumido quando indDeduzCredPres = 1),
 * apontando divergência de pAliqEfet ou de valor acima da tolerância de 1 centavo.
 */
export function evaluateCr005(
  item: ParsedNfeItem,
  govPurchaseReductionScale4: number,
): Cr005Evaluation {
  const details = item.ibsCbs?.details;
  if (!details) {
    return { findings: [], notices: [] };
  }

  const findings: AuditFinding[] = [];
  const notices: AuditNotice[] = [];

  // 1. IBS UF
  const ibsUf = details.ibsUf;
  const expectedUfEffectiveRate = calculateEffectiveRateScale4(
    ibsUf.nominalRateScale4,
    ibsUf.reduction?.reductionRateScale4 ?? 0,
    govPurchaseReductionScale4,
  );

  if (ibsUf.reduction && ibsUf.reduction.effectiveRateScale4 !== expectedUfEffectiveRate) {
    findings.push({
      ruleCode: "CR005",
      severity: "error",
      itemNumber: item.itemNumber,
      field: "IBSCBS.gIBSCBS.gIBSUF.gRed.pAliqEfet",
      message: `Item ${item.itemNumber}: alíquota efetiva do IBS UF (${formatRateScale4Percent(ibsUf.reduction.effectiveRateScale4)}) diverge da recalculada (${formatRateScale4Percent(expectedUfEffectiveRate)}).`,
      expected: formatRateScale4Percent(expectedUfEffectiveRate),
      found: formatRateScale4Percent(ibsUf.reduction.effectiveRateScale4),
      legalBasis: buildCr005LegalBasis(),
    });
  }

  const expectedUfCents = calculateExpectedTaxCents({
    baseCents: details.baseCents,
    baseReductionCents: details.baseReductionIbsCents,
    effectiveRateScale4: expectedUfEffectiveRate,
    deferralCents: ibsUf.deferral?.deferralCents ?? 0,
    refundCents: ibsUf.refund?.refundCents ?? 0,
  });

  const ufDiff = ibsUf.valueCents - expectedUfCents;
  if (Math.abs(ufDiff) > TOLERANCE_CENTS) {
    findings.push({
      ruleCode: "CR005",
      severity: "error",
      itemNumber: item.itemNumber,
      field: "IBSCBS.gIBSCBS.gIBSUF.vIBSUF",
      message: `Item ${item.itemNumber}: valor do IBS UF (${formatCentsBrl(ibsUf.valueCents)}) diverge do recalculado (${formatCentsBrl(expectedUfCents)}) em ${formatCentsBrl(Math.abs(ufDiff))}, acima da tolerância de R$ 0,01.`,
      expected: formatCentsBrl(expectedUfCents),
      found: formatCentsBrl(ibsUf.valueCents),
      expectedCents: expectedUfCents,
      foundCents: ibsUf.valueCents,
      differenceCents: ufDiff,
      legalBasis: buildCr005LegalBasis(),
    });
  }

  // 2. IBS Municipal
  const ibsMun = details.ibsMun;
  const expectedMunEffectiveRate = calculateEffectiveRateScale4(
    ibsMun.nominalRateScale4,
    ibsMun.reduction?.reductionRateScale4 ?? 0,
    govPurchaseReductionScale4,
  );

  if (ibsMun.reduction && ibsMun.reduction.effectiveRateScale4 !== expectedMunEffectiveRate) {
    findings.push({
      ruleCode: "CR005",
      severity: "error",
      itemNumber: item.itemNumber,
      field: "IBSCBS.gIBSCBS.gIBSMun.gRed.pAliqEfet",
      message: `Item ${item.itemNumber}: alíquota efetiva do IBS Municipal (${formatRateScale4Percent(ibsMun.reduction.effectiveRateScale4)}) diverge da recalculada (${formatRateScale4Percent(expectedMunEffectiveRate)}).`,
      expected: formatRateScale4Percent(expectedMunEffectiveRate),
      found: formatRateScale4Percent(ibsMun.reduction.effectiveRateScale4),
      legalBasis: buildCr005LegalBasis(),
    });
  }

  const expectedMunCents = calculateExpectedTaxCents({
    baseCents: details.baseCents,
    baseReductionCents: details.baseReductionIbsCents,
    effectiveRateScale4: expectedMunEffectiveRate,
    deferralCents: ibsMun.deferral?.deferralCents ?? 0,
    refundCents: ibsMun.refund?.refundCents ?? 0,
  });

  const munDiff = ibsMun.valueCents - expectedMunCents;
  if (Math.abs(munDiff) > TOLERANCE_CENTS) {
    findings.push({
      ruleCode: "CR005",
      severity: "error",
      itemNumber: item.itemNumber,
      field: "IBSCBS.gIBSCBS.gIBSMun.vIBSMun",
      message: `Item ${item.itemNumber}: valor do IBS Municipal (${formatCentsBrl(ibsMun.valueCents)}) diverge do recalculado (${formatCentsBrl(expectedMunCents)}) em ${formatCentsBrl(Math.abs(munDiff))}, acima da tolerância de R$ 0,01.`,
      expected: formatCentsBrl(expectedMunCents),
      found: formatCentsBrl(ibsMun.valueCents),
      expectedCents: expectedMunCents,
      foundCents: ibsMun.valueCents,
      differenceCents: munDiff,
      legalBasis: buildCr005LegalBasis(),
    });
  }

  // 3. vIBS total do item (deduzindo vCredPres de IBS quando indDeduzCredPres = 1)
  let ibsCredPresDeduction = 0;
  const credPresOper = item.ibsCbs?.credPresOper ?? null;
  if (credPresOper !== null) {
    const credPresEntry = findCredPres(credPresOper.code);
    if (!credPresEntry) {
      notices.push({
        code: "NOT_CHECKED",
        itemNumber: item.itemNumber,
        group: "cCredPres",
        message: `Item ${item.itemNumber}: código de crédito presumido "${credPresOper.code}" não encontrado na tabela oficial; conferência de vIBS com dedução de crédito presumido não aplicada.`,
      });
      return { findings, notices };
    }
    if (credPresEntry.deductsFromTotal === true && credPresOper.ibs?.creditCents !== null) {
      ibsCredPresDeduction = credPresOper.ibs?.creditCents ?? 0;
    }
  }

  const expectedIbsTotalCents = expectedUfCents + expectedMunCents - ibsCredPresDeduction;
  const totalDiff = details.ibsTotalCents - expectedIbsTotalCents;
  if (Math.abs(totalDiff) > TOLERANCE_CENTS) {
    findings.push({
      ruleCode: "CR005",
      severity: "error",
      itemNumber: item.itemNumber,
      field: "IBSCBS.gIBSCBS.vIBS",
      message: `Item ${item.itemNumber}: valor total do IBS (${formatCentsBrl(details.ibsTotalCents)}) diverge do recalculado (${formatCentsBrl(expectedIbsTotalCents)}) em ${formatCentsBrl(Math.abs(totalDiff))}, acima da tolerância de R$ 0,01.`,
      expected: formatCentsBrl(expectedIbsTotalCents),
      found: formatCentsBrl(details.ibsTotalCents),
      expectedCents: expectedIbsTotalCents,
      foundCents: details.ibsTotalCents,
      differenceCents: totalDiff,
      legalBasis: buildCr005LegalBasis(),
    });
  }

  return { findings, notices };
}
