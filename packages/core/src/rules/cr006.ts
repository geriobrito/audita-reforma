import { formatCentsBrl, sumCentsSafe } from "../money.js";
import type { AuditFinding, ParsedNfe } from "../types.js";
import { buildCr006LegalBasis } from "./legal-basis.js";

function compareTotalField(
  field: string,
  label: string,
  foundCents: number,
  expectedCents: number,
): AuditFinding | null {
  const diffCents = foundCents - expectedCents;
  if (diffCents === 0) {
    return null;
  }
  return {
    ruleCode: "CR006",
    severity: "error",
    itemNumber: null,
    field,
    message: `Total ${label} em IBSCBSTot (${formatCentsBrl(foundCents)}) diverge da soma dos itens (${formatCentsBrl(expectedCents)}) em ${formatCentsBrl(Math.abs(diffCents))}.`,
    expected: formatCentsBrl(expectedCents),
    found: formatCentsBrl(foundCents),
    expectedCents,
    foundCents,
    differenceCents: diffCents,
    legalBasis: buildCr006LegalBasis(),
  };
}

/**
 * CR006 — Confere todos os totalizadores presentes em total/IBSCBSTot contra a soma exata dos
 * itens (respeitando vBCIBSCBS opcional na NT 2025.002 v1.60/v1.61 e cobrindo vDif, vDevTrib,
 * vCredPres e vCredPresCondSus).
 */
export function evaluateCr006(nfe: ParsedNfe): readonly AuditFinding[] {
  const itemsWithDetails = nfe.items.filter((item) => item.ibsCbs?.details !== null && item.ibsCbs !== null);
  const itemsWithCredPres = nfe.items.filter((item) => item.ibsCbs?.credPresOper !== null && item.ibsCbs !== null);

  if (nfe.totals === null) {
    if (itemsWithDetails.length === 0 && itemsWithCredPres.length === 0) {
      return [];
    }
    return [
      {
        ruleCode: "CR006",
        severity: "error",
        itemNumber: null,
        field: "IBSCBSTot",
        message:
          "Grupo total/IBSCBSTot ausente na NF-e, embora existam itens com tributação ou crédito presumido de IBS/CBS.",
        expected: "Grupo <IBSCBSTot> preenchido com a soma dos itens",
        found: "ausente",
        legalBasis: buildCr006LegalBasis(),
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

  const checks: Array<AuditFinding | null> = [];

  // vBCIBSCBS é opcional na NT 2025.002 v1.60/v1.61 — só compara se presente
  if (nfe.totals.baseCents !== null) {
    checks.push(
      compareTotalField("IBSCBSTot.vBCIBSCBS", "da base de cálculo (vBCIBSCBS)", nfe.totals.baseCents, sumBase),
    );
  }

  if (nfe.totals.ibs !== null) {
    checks.push(
      compareTotalField("IBSCBSTot.gIBS.gIBSUF.vDif", "de diferimento do IBS UF (vDif)", nfe.totals.ibs.uf.deferralCents, sumIbsUfDif),
      compareTotalField("IBSCBSTot.gIBS.gIBSUF.vDevTrib", "de devolução do IBS UF (vDevTrib)", nfe.totals.ibs.uf.refundCents, sumIbsUfDevTrib),
      compareTotalField("IBSCBSTot.gIBS.gIBSUF.vIBSUF", "do IBS UF (vIBSUF)", nfe.totals.ibs.uf.valueCents, sumIbsUfVal),
      compareTotalField("IBSCBSTot.gIBS.gIBSMun.vDif", "de diferimento do IBS Municipal (vDif)", nfe.totals.ibs.mun.deferralCents, sumIbsMunDif),
      compareTotalField("IBSCBSTot.gIBS.gIBSMun.vDevTrib", "de devolução do IBS Municipal (vDevTrib)", nfe.totals.ibs.mun.refundCents, sumIbsMunDevTrib),
      compareTotalField("IBSCBSTot.gIBS.gIBSMun.vIBSMun", "do IBS Municipal (vIBSMun)", nfe.totals.ibs.mun.valueCents, sumIbsMunVal),
      compareTotalField("IBSCBSTot.gIBS.vIBS", "do IBS (vIBS)", nfe.totals.ibs.totalCents, sumIbsTotal),
      compareTotalField("IBSCBSTot.gIBS.vCredPres", "de crédito presumido do IBS (vCredPres)", nfe.totals.ibs.presumedCreditCents, sumIbsCredPres),
      compareTotalField("IBSCBSTot.gIBS.vCredPresCondSus", "de crédito presumido sob condição suspensiva do IBS (vCredPresCondSus)", nfe.totals.ibs.suspendedPresumedCreditCents, sumIbsCredPresCondSus),
    );
  }

  if (nfe.totals.cbs !== null) {
    checks.push(
      compareTotalField("IBSCBSTot.gCBS.vDif", "de diferimento da CBS (vDif)", nfe.totals.cbs.deferralCents, sumCbsDif),
      compareTotalField("IBSCBSTot.gCBS.vDevTrib", "de devolução da CBS (vDevTrib)", nfe.totals.cbs.refundCents, sumCbsDevTrib),
      compareTotalField("IBSCBSTot.gCBS.vCBS", "da CBS (vCBS)", nfe.totals.cbs.totalCents, sumCbsVal),
      compareTotalField("IBSCBSTot.gCBS.vCredPres", "de crédito presumido da CBS (vCredPres)", nfe.totals.cbs.presumedCreditCents, sumCbsCredPres),
      compareTotalField("IBSCBSTot.gCBS.vCredPresCondSus", "de crédito presumido sob condição suspensiva da CBS (vCredPresCondSus)", nfe.totals.cbs.suspendedPresumedCreditCents, sumCbsCredPresCondSus),
    );
  }

  return checks.filter((finding): finding is AuditFinding => finding !== null);
}
