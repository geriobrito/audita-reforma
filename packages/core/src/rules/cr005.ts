import { findCredPres } from "@audita-reforma/dados";
import { calculateExpectedTaxCents, formatCentsBrl } from "../money.js";
import type {
  AuditFinding,
  AuditNotice,
  ParsedNfeDocumentMeta,
  ParsedNfeItem,
} from "../types.js";
import { evaluateDeferral, evaluateRefund } from "./deferral-refund.js";
import { buildCr005LegalBasis } from "./legal-basis.js";
import { evaluateRateReduction } from "./rate-reduction.js";
import { TOLERANCE_CENTS, buildTaxSliceContext } from "./tax-slice.js";

const IBS_SLICES = [
  { name: "gIBSUF", valueTag: "vIBSUF", valueLabel: "IBS UF" },
  { name: "gIBSMun", valueTag: "vIBSMun", valueLabel: "IBS Municipal" },
] as const;

export interface Cr005Evaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
}

/**
 * CR005 — Confere redução de alíquota (gRed), diferimento (gDif) e devolução (gDevTrib) do IBS
 * contra as tabelas oficiais e a NT, e recalcula IBS UF, IBS Municipal e vIBS do item
 * (considerando compra governamental e dedução de crédito presumido quando indDeduzCredPres = 1),
 * apontando divergência acima da tolerância de 1 centavo.
 */
export function evaluateCr005(
  item: ParsedNfeItem,
  document: ParsedNfeDocumentMeta,
): Cr005Evaluation {
  const details = item.ibsCbs?.details;
  if (!details) {
    return { findings: [], notices: [] };
  }

  const findings: AuditFinding[] = [];
  const notices: AuditNotice[] = [];

  const expectedCentsBySlice = IBS_SLICES.map(({ name, valueTag, valueLabel }) => {
    const slice = name === "gIBSUF" ? details.ibsUf : details.ibsMun;
    const context = buildTaxSliceContext(item, name);
    const reduction = evaluateRateReduction(context, slice, document.govPurchase);
    const deferral = evaluateDeferral(
      context,
      slice,
      details.baseCents,
      reduction.expectedRateScale4,
    );
    const refund = evaluateRefund(context, slice, document.issuedAt);
    findings.push(...reduction.findings, ...deferral.findings, ...refund.findings);
    notices.push(...refund.notices);

    // Sem gDif obrigatório não há como recalcular a parcela: vIBS usa o valor declarado.
    if (deferral.deferralCents === null) {
      return slice.valueCents;
    }

    const expectedCents = calculateExpectedTaxCents({
      baseCents: details.baseCents,
      baseReductionCents: details.baseReductionIbsCents,
      effectiveRateScale4: reduction.expectedRateScale4,
      deferralCents: deferral.deferralCents,
      refundCents: refund.refundCents,
    });

    const diffCents = slice.valueCents - expectedCents;
    if (Math.abs(diffCents) > TOLERANCE_CENTS) {
      findings.push({
        ruleCode: "CR005",
        severity: "error",
        itemNumber: item.itemNumber,
        field: `IBSCBS.gIBSCBS.${name}.${valueTag}`,
        message: `Item ${item.itemNumber}: valor do ${valueLabel} (${formatCentsBrl(slice.valueCents)}) diverge do recalculado (${formatCentsBrl(expectedCents)}) em ${formatCentsBrl(Math.abs(diffCents))}, acima da tolerância de R$ 0,01.`,
        expected: formatCentsBrl(expectedCents),
        found: formatCentsBrl(slice.valueCents),
        expectedCents,
        foundCents: slice.valueCents,
        differenceCents: diffCents,
        legalBasis: buildCr005LegalBasis(),
      });
    }

    return expectedCents;
  });

  // vIBS total do item (deduzindo vCredPres de IBS quando indDeduzCredPres = 1)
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

  const expectedIbsTotalCents =
    expectedCentsBySlice.reduce((total, cents) => total + cents, 0) - ibsCredPresDeduction;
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
