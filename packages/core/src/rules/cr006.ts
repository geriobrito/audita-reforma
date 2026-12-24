import { formatCentsBrl, sumCentsSafe } from "../money.js";
import type { AuditFinding, ParsedNfe } from "../types.js";
import { FINDING_ACTIONS } from "./actions.js";
import { buildCr006LegalBasis } from "./legal-basis.js";
import { describeRejection } from "./tax-slice.js";
import type { NtValidation } from "./tax-slice.js";

/** Compara um total com a soma dos itens. Total não informado (null) conta como zero. */
export function compareTotalField(
  field: string,
  label: string,
  declaredCents: number | null,
  expectedCents: number,
  validation?: NtValidation,
): AuditFinding | null {
  const foundCents = declaredCents ?? 0;
  const diffCents = foundCents - expectedCents;
  if (diffCents === 0) {
    return null;
  }
  const problem =
    declaredCents === null
      ? `Total ${label} ausente em IBSCBSTot, embora a soma dos itens seja ${formatCentsBrl(expectedCents)}.`
      : `Total ${label} em IBSCBSTot (${formatCentsBrl(foundCents)}) diverge da soma dos itens (${formatCentsBrl(expectedCents)}) em ${formatCentsBrl(Math.abs(diffCents))}.`;
  return {
    ruleCode: "CR006",
    severity: "error",
    itemNumber: null,
    field,
    message: validation ? `${problem} ${describeRejection(validation)}` : problem,
    expected: formatCentsBrl(expectedCents),
    found: declaredCents === null ? "ausente" : formatCentsBrl(foundCents),
    expectedCents,
    foundCents,
    differenceCents: diffCents,
    legalBasis: buildCr006LegalBasis(validation ?? { rule: "IBSCBSTot" }),
    action: FINDING_ACTIONS.wrongTotal(label, expectedCents, declaredCents === null),
  };
}

/**
 * CR006 — Exige total/IBSCBSTot quando algum item tem IBSCBS e confere os totalizadores contra a
 * soma exata dos itens: tributos, vDif, vDevTrib, crédito presumido e estorno de crédito. Grupo de
 * total ausente conta como zero; só vBCIBSCBS é opcional (NT 2025.002, desde a v1.60).
 */
export function evaluateCr006(nfe: ParsedNfe): readonly AuditFinding[] {
  const itemsWithDetails = nfe.items.filter((item) => item.ibsCbs?.details !== null && item.ibsCbs !== null);
  const itemsWithCredPres = nfe.items.filter((item) => item.ibsCbs?.credPresOper !== null && item.ibsCbs !== null);

  const { totals } = nfe;
  if (totals === null) {
    if (nfe.items.every((item) => item.ibsCbs === null)) {
      return [];
    }
    return [
      {
        ruleCode: "CR006",
        severity: "error",
        itemNumber: null,
        field: "IBSCBSTot",
        message: `Grupo total/IBSCBSTot ausente, embora a nota tenha item com o grupo IBSCBS, mesmo que sem tributação. ${describeRejection({ rejection: "1119", rule: "W34-20" })}`,
        expected: "Grupo <IBSCBSTot> informado",
        found: "ausente",
        legalBasis: buildCr006LegalBasis({ rule: "W34-20" }),
        action: FINDING_ACTIONS.missingTotals,
      },
    ];
  }

  const sumBase = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.baseCents),
    "IBSCBSTot.vBCIBSCBS",
  );
  const sumIbsUfDif = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.ibsUf.deferral?.deferralCents ?? 0),
    "IBSCBSTot.gIBS.gIBSUF.vDif",
  );
  const sumIbsUfDevTrib = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.ibsUf.refund?.refundCents ?? 0),
    "IBSCBSTot.gIBS.gIBSUF.vDevTrib",
  );
  const sumIbsUfVal = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.ibsUf.valueCents),
    "IBSCBSTot.gIBS.gIBSUF.vIBSUF",
  );
  const sumIbsMunDif = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.ibsMun.deferral?.deferralCents ?? 0),
    "IBSCBSTot.gIBS.gIBSMun.vDif",
  );
  const sumIbsMunDevTrib = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.ibsMun.refund?.refundCents ?? 0),
    "IBSCBSTot.gIBS.gIBSMun.vDevTrib",
  );
  const sumIbsMunVal = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.ibsMun.valueCents),
    "IBSCBSTot.gIBS.gIBSMun.vIBSMun",
  );
  const sumIbsTotal = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.ibsTotalCents),
    "IBSCBSTot.gIBS.vIBS",
  );
  const sumIbsCredPres = sumCentsSafe(
    itemsWithCredPres.map((item) => item.ibsCbs!.credPresOper!.ibs?.creditCents ?? 0),
    "IBSCBSTot.gIBS.vCredPres",
  );
  const sumIbsCredPresCondSus = sumCentsSafe(
    itemsWithCredPres.map((item) => item.ibsCbs!.credPresOper!.ibs?.suspendedCreditCents ?? 0),
    "IBSCBSTot.gIBS.vCredPresCondSus",
  );

  const sumCbsDif = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.cbs.deferral?.deferralCents ?? 0),
    "IBSCBSTot.gCBS.vDif",
  );
  const sumCbsDevTrib = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.cbs.refund?.refundCents ?? 0),
    "IBSCBSTot.gCBS.vDevTrib",
  );
  const sumCbsVal = sumCentsSafe(
    itemsWithDetails.map((item) => item.ibsCbs!.details!.cbs.valueCents),
    "IBSCBSTot.gCBS.vCBS",
  );
  const sumCbsCredPres = sumCentsSafe(
    itemsWithCredPres.map((item) => item.ibsCbs!.credPresOper!.cbs?.creditCents ?? 0),
    "IBSCBSTot.gCBS.vCredPres",
  );
  const sumCbsCredPresCondSus = sumCentsSafe(
    itemsWithCredPres.map((item) => item.ibsCbs!.credPresOper!.cbs?.suspendedCreditCents ?? 0),
    "IBSCBSTot.gCBS.vCredPresCondSus",
  );

  const creditReversals = nfe.items.flatMap((item) => item.ibsCbs?.creditReversal ?? []);
  const sumIbsReversal = sumCentsSafe(
    creditReversals.map((reversal) => reversal.ibsCents),
    "IBSCBSTot.gEstornoCred.vIBSEstCred",
  );
  const sumCbsReversal = sumCentsSafe(
    creditReversals.map((reversal) => reversal.cbsCents),
    "IBSCBSTot.gEstornoCred.vCBSEstCred",
  );

  const checks: Array<AuditFinding | null> = [];

  // vBCIBSCBS é opcional desde a NT 2025.002 v1.60 — só compara se presente
  if (totals.baseCents !== null) {
    checks.push(
      compareTotalField("IBSCBSTot.vBCIBSCBS", "da base de cálculo (vBCIBSCBS)", totals.baseCents, sumBase),
    );
  }

  const { ibs, cbs } = totals;
  checks.push(
    compareTotalField("IBSCBSTot.gIBS.gIBSUF.vDif", "de diferimento do IBS UF (vDif)", ibs?.uf.deferralCents ?? null, sumIbsUfDif),
    compareTotalField("IBSCBSTot.gIBS.gIBSUF.vDevTrib", "de devolução do IBS UF (vDevTrib)", ibs?.uf.refundCents ?? null, sumIbsUfDevTrib),
    compareTotalField("IBSCBSTot.gIBS.gIBSUF.vIBSUF", "do IBS UF (vIBSUF)", ibs?.uf.valueCents ?? null, sumIbsUfVal),
    compareTotalField("IBSCBSTot.gIBS.gIBSMun.vDif", "de diferimento do IBS Municipal (vDif)", ibs?.mun.deferralCents ?? null, sumIbsMunDif),
    compareTotalField("IBSCBSTot.gIBS.gIBSMun.vDevTrib", "de devolução do IBS Municipal (vDevTrib)", ibs?.mun.refundCents ?? null, sumIbsMunDevTrib),
    compareTotalField("IBSCBSTot.gIBS.gIBSMun.vIBSMun", "do IBS Municipal (vIBSMun)", ibs?.mun.valueCents ?? null, sumIbsMunVal),
    compareTotalField("IBSCBSTot.gIBS.vIBS", "do IBS (vIBS)", ibs?.totalCents ?? null, sumIbsTotal),
    compareTotalField("IBSCBSTot.gIBS.vCredPres", "de crédito presumido do IBS (vCredPres)", ibs?.presumedCreditCents ?? null, sumIbsCredPres),
    compareTotalField("IBSCBSTot.gIBS.vCredPresCondSus", "de crédito presumido sob condição suspensiva do IBS (vCredPresCondSus)", ibs?.suspendedPresumedCreditCents ?? null, sumIbsCredPresCondSus),
  );
  checks.push(
    compareTotalField("IBSCBSTot.gCBS.vDif", "de diferimento da CBS (vDif)", cbs?.deferralCents ?? null, sumCbsDif),
    compareTotalField("IBSCBSTot.gCBS.vDevTrib", "de devolução da CBS (vDevTrib)", cbs?.refundCents ?? null, sumCbsDevTrib),
    compareTotalField("IBSCBSTot.gCBS.vCBS", "da CBS (vCBS)", cbs?.totalCents ?? null, sumCbsVal),
    compareTotalField("IBSCBSTot.gCBS.vCredPres", "de crédito presumido da CBS (vCredPres)", cbs?.presumedCreditCents ?? null, sumCbsCredPres),
    compareTotalField("IBSCBSTot.gCBS.vCredPresCondSus", "de crédito presumido sob condição suspensiva da CBS (vCredPresCondSus)", cbs?.suspendedPresumedCreditCents ?? null, sumCbsCredPresCondSus),
  );
  checks.push(
    compareTotalField(
      "IBSCBSTot.gEstornoCred.vIBSEstCred",
      "de estorno de crédito do IBS (vIBSEstCred)",
      totals.creditReversal?.ibsCents ?? null,
      sumIbsReversal,
      { rejection: "1176", rule: "W59f-10" },
    ),
    compareTotalField(
      "IBSCBSTot.gEstornoCred.vCBSEstCred",
      "de estorno de crédito da CBS (vCBSEstCred)",
      totals.creditReversal?.cbsCents ?? null,
      sumCbsReversal,
      { rejection: "1177", rule: "W59g-10" },
    ),
  );

  return checks.filter((finding): finding is AuditFinding => finding !== null);
}
