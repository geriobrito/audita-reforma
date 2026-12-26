import type { IsoDate } from "@audita-reforma/dados";
import { toCalendarDate } from "../calendar-date.js";
import { formatCentsBrl, sumCentsSafe } from "../money.js";
import type { AuditFinding, ParsedNfe } from "../types.js";
import { FINDING_ACTIONS } from "./actions.js";
import { buildCr006LegalBasis } from "./legal-basis.js";
import { createFinding } from "./registry/create.js";
import type { NfeFindingId } from "./registry/nfe-findings.js";
import { ntRule } from "./registry/nt-rules.js";
import type { NtRuleId } from "./registry/nt-rules.js";
import { sefazRejection } from "./registry/rejections.js";

/** Total conferido contra a soma dos itens: o caminho do campo é o do registro. */
type TotalField = NfeFindingId extends infer Id
  ? Id extends `CR006.${infer Field extends `IBSCBSTot.${string}`}`
    ? Field
    : never
  : never;

/** Por que a diferença é aviso, e não erro, quando só o leiaute descreve o total. */
interface LayoutOnlyTotal {
  readonly warningReason: string;
}

const OPTIONAL_BASE: LayoutOnlyTotal = {
  warningReason:
    "desde a NT 2025.002 v1.60 este total é facultativo e nenhuma regra de validação o compara com os itens",
};
const UNVALIDATED_TOTAL: LayoutOnlyTotal = {
  warningReason:
    "nenhuma regra de validação da NT 2025.002 compara este total com a soma dos itens",
};

/**
 * Compara um total com a soma dos itens. Total não informado (null) conta como zero. `basis` é a regra
 * da NT que confere o total ou, quando só o leiaute o descreve, o motivo de ser aviso.
 */
export function compareTotalField(
  issuedAt: IsoDate | null,
  field: TotalField,
  label: string,
  declaredCents: number | null,
  expectedCents: number,
  basis: NtRuleId | LayoutOnlyTotal,
): AuditFinding | null {
  const foundCents = declaredCents ?? 0;
  const diffCents = foundCents - expectedCents;
  if (diffCents === 0) {
    return null;
  }
  const validation = typeof basis === "string" ? ntRule(basis) : null;
  const isMissing = declaredCents === null;
  const problem = isMissing
    ? `Total ${label} ausente em IBSCBSTot, embora a soma dos itens seja ${formatCentsBrl(expectedCents)}.`
    : `Total ${label} em IBSCBSTot (${formatCentsBrl(foundCents)}) diverge da soma dos itens (${formatCentsBrl(expectedCents)}) em ${formatCentsBrl(Math.abs(diffCents))}.`;
  return createFinding(`CR006.${field}`, {
    issuedAt,
    itemNumber: null,
    field,
    message:
      typeof basis === "string"
        ? problem
        : `${problem} É aviso, e não erro, porque ${basis.warningReason}.`,
    expected: formatCentsBrl(expectedCents),
    found: isMissing ? "ausente" : formatCentsBrl(foundCents),
    expectedCents,
    foundCents,
    differenceCents: diffCents,
    legalBasis: buildCr006LegalBasis(validation ?? { rule: "IBSCBSTot" }),
    action:
      validation !== null
        ? FINDING_ACTIONS.wrongTotal(label, expectedCents, isMissing)
        : FINDING_ACTIONS.uncheckedTotal(label, expectedCents, isMissing),
    ...(validation !== null ? { rejection: sefazRejection(validation, issuedAt) } : {}),
  });
}

/**
 * CR006 — Exige total/IBSCBSTot quando algum item tem IBSCBS e confere os totalizadores contra a
 * soma exata dos itens: tributos, vDif, vDevTrib, crédito presumido e estorno de crédito. Grupo de
 * total ausente conta como zero; só vBCIBSCBS é opcional (NT 2025.002, desde a v1.60).
 */
export function evaluateCr006(nfe: ParsedNfe): readonly AuditFinding[] {
  const itemsWithDetails = nfe.items.filter(
    (item) => item.ibsCbs?.details !== null && item.ibsCbs !== null,
  );
  const itemsWithCredPres = nfe.items.filter(
    (item) => item.ibsCbs?.credPresOper !== null && item.ibsCbs !== null,
  );

  const issuedAt = toCalendarDate(nfe.document.issuedAt);
  const { totals } = nfe;
  if (totals === null) {
    if (nfe.items.every((item) => item.ibsCbs === null)) {
      return [];
    }
    return [
      createFinding("CR006.missingTotals", {
        issuedAt,
        itemNumber: null,
        field: "IBSCBSTot",
        message: `Grupo total/IBSCBSTot ausente, embora a nota tenha item com o grupo IBSCBS, mesmo que sem tributação.`,
        expected: "Grupo <IBSCBSTot> informado",
        found: "ausente",
        legalBasis: buildCr006LegalBasis({ rule: "W34-20" }),
        action: FINDING_ACTIONS.missingTotals,
        rejection: sefazRejection(ntRule("W34-20"), issuedAt),
      }),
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
      compareTotalField(
        issuedAt,
        "IBSCBSTot.vBCIBSCBS",
        "da base de cálculo (vBCIBSCBS)",
        totals.baseCents,
        sumBase,
        OPTIONAL_BASE,
      ),
    );
  }

  const { ibs, cbs } = totals;
  checks.push(
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gIBS.gIBSUF.vDif",
      "de diferimento do IBS UF (vDif)",
      ibs?.uf.deferralCents ?? null,
      sumIbsUfDif,
      "W38-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gIBS.gIBSUF.vDevTrib",
      "de devolução do IBS UF (vDevTrib)",
      ibs?.uf.refundCents ?? null,
      sumIbsUfDevTrib,
      "W39-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gIBS.gIBSUF.vIBSUF",
      "do IBS UF (vIBSUF)",
      ibs?.uf.valueCents ?? null,
      sumIbsUfVal,
      "W41-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gIBS.gIBSMun.vDif",
      "de diferimento do IBS Municipal (vDif)",
      ibs?.mun.deferralCents ?? null,
      sumIbsMunDif,
      "W43-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gIBS.gIBSMun.vDevTrib",
      "de devolução do IBS Municipal (vDevTrib)",
      ibs?.mun.refundCents ?? null,
      sumIbsMunDevTrib,
      "W44-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gIBS.gIBSMun.vIBSMun",
      "do IBS Municipal (vIBSMun)",
      ibs?.mun.valueCents ?? null,
      sumIbsMunVal,
      "W46-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gIBS.vIBS",
      "do IBS (vIBS)",
      ibs?.totalCents ?? null,
      sumIbsTotal,
      "W47-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gIBS.vCredPres",
      "de crédito presumido do IBS (vCredPres)",
      ibs?.presumedCreditCents ?? null,
      sumIbsCredPres,
      "W48-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gIBS.vCredPresCondSus",
      "de crédito presumido sob condição suspensiva do IBS (vCredPresCondSus)",
      ibs?.suspendedPresumedCreditCents ?? null,
      sumIbsCredPresCondSus,
      UNVALIDATED_TOTAL,
    ),
  );
  checks.push(
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gCBS.vDif",
      "de diferimento da CBS (vDif)",
      cbs?.deferralCents ?? null,
      sumCbsDif,
      "W53-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gCBS.vDevTrib",
      "de devolução da CBS (vDevTrib)",
      cbs?.refundCents ?? null,
      sumCbsDevTrib,
      "W54-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gCBS.vCBS",
      "da CBS (vCBS)",
      cbs?.totalCents ?? null,
      sumCbsVal,
      "W56-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gCBS.vCredPres",
      "de crédito presumido da CBS (vCredPres)",
      cbs?.presumedCreditCents ?? null,
      sumCbsCredPres,
      "W56a-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gCBS.vCredPresCondSus",
      "de crédito presumido sob condição suspensiva da CBS (vCredPresCondSus)",
      cbs?.suspendedPresumedCreditCents ?? null,
      sumCbsCredPresCondSus,
      UNVALIDATED_TOTAL,
    ),
  );
  checks.push(
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gEstornoCred.vIBSEstCred",
      "de estorno de crédito do IBS (vIBSEstCred)",
      totals.creditReversal?.ibsCents ?? null,
      sumIbsReversal,
      "W59f-10",
    ),
    compareTotalField(
      issuedAt,
      "IBSCBSTot.gEstornoCred.vCBSEstCred",
      "de estorno de crédito da CBS (vCBSEstCred)",
      totals.creditReversal?.cbsCents ?? null,
      sumCbsReversal,
      "W59g-10",
    ),
  );

  return checks.filter((finding): finding is AuditFinding => finding !== null);
}
