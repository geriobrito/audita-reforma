import { findCredPres } from "@audita-reforma/dados";
import { toCalendarDate } from "../calendar-date.js";
import { calculateExpectedTaxCents, formatCentsBrl } from "../money.js";
import type {
  AuditFinding,
  AuditNotice,
  ParsedIbsCbsDetails,
  ParsedNfeDocumentMeta,
  ParsedNfeItem,
} from "../types.js";
import { quoteCode } from "../xml/official-format.js";
import { FINDING_ACTIONS, NOTICE_ACTIONS } from "./actions.js";
import { evaluateDeferral, evaluateRefund } from "./deferral-refund.js";
import { buildCr005LegalBasis } from "./legal-basis.js";
import { evaluateRateReduction } from "./rate-reduction.js";
import { createFinding, createNotice } from "./registry/create.js";
import { ntRule } from "./registry/nt-rules.js";
import { sefazRejection } from "./registry/rejections.js";
import {
  TOLERANCE_CENTS,
  buildTaxSliceContext,
  createTaxValueFinding,
  describeRejection,
  getTaxSlice,
} from "./tax-slice.js";

const IBS_SLICES = [
  { name: "gIBSUF", valueTag: "vIBSUF", valueLabel: "IBS UF" },
  { name: "gIBSMun", valueTag: "vIBSMun", valueLabel: "IBS Municipal" },
] as const;

export interface Cr005Evaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
  /** vIBS recalculado, com as parcelas certas; null quando não há como recalculá-lo. */
  readonly recalculatedCents: number | null;
}

interface IbsItemTotalEvaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
  /** Crédito presumido deduzido de vIBS. */
  readonly deductedCents: number;
}

/** Número do artigo no início do texto da tabela oficial (ex.: "Art. 171. O contribuinte…"). */
function findLawArticleNumber(reference: string | null | undefined): string | null {
  return /^\s*Art\. (\d+)/.exec(reference ?? "")?.[1] ?? null;
}

/** NT 2025.002 v1.62: vIBS é a soma exata das parcelas declaradas. */
const IBS_TOTAL_VALIDATION = ntRule("UB54a-10");

/**
 * Confere vIBS contra vIBSUF + vIBSMun declarados na nota, sem tolerância, menos vCredPres quando
 * a tabela oficial manda deduzi-lo (indDeduzCredPres = 1). O erro de uma parcela é apontado nela
 * e não se repete em vIBS.
 */
function evaluateIbsItemTotal(
  item: ParsedNfeItem,
  details: ParsedIbsCbsDetails,
  document: ParsedNfeDocumentMeta,
): IbsItemTotalEvaluation {
  const { itemNumber } = item;

  const notices: AuditNotice[] = [];
  const slicesCents = details.ibsUf.valueCents + details.ibsMun.valueCents;
  const credPresOper = item.ibsCbs?.credPresOper ?? null;
  const creditCents = credPresOper?.ibs?.creditCents ?? 0;
  const credPresEntry = credPresOper !== null ? findCredPres(credPresOper.code) : undefined;

  let deductedCents = credPresEntry?.deductsFromTotal === true ? creditCents : 0;
  if (credPresOper !== null && !credPresEntry) {
    notices.push(
      createNotice("CR005.unknownPresumedCredit", {
        itemNumber,
        group: "cCredPres",
        tax: "IBS",
        message: `Item ${itemNumber}: código de crédito presumido ${quoteCode("cCredPres", credPresOper.code)} não encontrado na tabela oficial. Não é possível saber se vCredPres deve ser deduzido de vIBS; só é apontado erro se o valor não fechar nem com a dedução nem sem ela.`,
        action: NOTICE_ACTIONS.unknownPresumedCredit,
      }),
    );
    const withoutDeduction = Math.abs(details.ibsTotalCents - slicesCents);
    const withDeduction = Math.abs(details.ibsTotalCents - (slicesCents - creditCents));
    deductedCents = withDeduction < withoutDeduction ? creditCents : 0;
  }

  const expectedCents = slicesCents - deductedCents;
  const differenceCents = details.ibsTotalCents - expectedCents;
  if (differenceCents === 0) {
    return { findings: [], notices, deductedCents };
  }

  const issuedAt = toCalendarDate(document.issuedAt);
  const expected = formatCentsBrl(expectedCents);
  const found = formatCentsBrl(details.ibsTotalCents);
  const formula =
    deductedCents !== 0
      ? `vIBSUF + vIBSMun − vCredPres (${formatCentsBrl(deductedCents)})`
      : "vIBSUF + vIBSMun";
  return {
    findings: [
      createFinding("CR005.vIBS", {
        itemNumber,
        field: "IBSCBS.gIBSCBS.vIBS",
        message: `Item ${itemNumber}: valor total do IBS (${found}) diverge em ${formatCentsBrl(Math.abs(differenceCents))} da soma das parcelas declaradas na nota: ${formula} = ${expected}. ${describeRejection(IBS_TOTAL_VALIDATION)}`,
        expected,
        found,
        expectedCents,
        foundCents: details.ibsTotalCents,
        differenceCents,
        legalBasis: buildCr005LegalBasis({
          issuedAt,
          deductedCreditArticle:
            deductedCents !== 0 ? findLawArticleNumber(credPresEntry?.lc214Reference) : null,
          differenceCents,
        }),
        action: FINDING_ACTIONS.wrongIbsTotal(expectedCents, deductedCents !== 0),
        rejection: sefazRejection(IBS_TOTAL_VALIDATION, issuedAt),
      }),
    ],
    notices,
    deductedCents,
  };
}

/**
 * CR005 — Confere redução de alíquota (gRed), diferimento (gDif) e devolução (gDevTrib) do IBS
 * contra as tabelas oficiais e a NT, recalcula vIBSUF e vIBSMun do item (com tolerância de
 * 1 centavo) e confere se vIBS é a soma exata das parcelas declaradas.
 */
export function evaluateCr005(
  item: ParsedNfeItem,
  document: ParsedNfeDocumentMeta,
): Cr005Evaluation {
  const details = item.ibsCbs?.details;
  if (!details) {
    return { findings: [], notices: [], recalculatedCents: null };
  }

  const findings: AuditFinding[] = [];
  const notices: AuditNotice[] = [];
  let slicesCents: number | null = 0;

  for (const { name, valueTag, valueLabel } of IBS_SLICES) {
    const slice = getTaxSlice(details, name);
    const context = buildTaxSliceContext(item, name, document);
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

    // Sem gDif obrigatório não há como recalcular a parcela.
    if (deferral.deferralCents === null) {
      slicesCents = null;
      continue;
    }

    const expectedCents = calculateExpectedTaxCents({
      baseCents: details.baseCents,
      baseReductionCents: details.baseReductionIbsCents,
      effectiveRateScale4: reduction.expectedRateScale4,
      deferralCents: deferral.deferralCents,
      refundCents: refund.refundCents,
    });

    if (slicesCents !== null) {
      slicesCents += expectedCents;
    }
    if (Math.abs(slice.valueCents - expectedCents) > TOLERANCE_CENTS) {
      findings.push(
        createTaxValueFinding(
          context,
          valueTag,
          `do ${valueLabel}`,
          { expected: expectedCents, found: slice.valueCents },
          {
            slice,
            baseCents: details.baseCents,
            baseReductionCents: details.baseReductionIbsCents,
            hasDeferral: deferral.deferralCents > 0,
          },
        ),
      );
    }
  }

  const total = evaluateIbsItemTotal(item, details, document);
  return {
    findings: [...findings, ...total.findings],
    notices: [...notices, ...total.notices],
    recalculatedCents: slicesCents === null ? null : slicesCents - total.deductedCents,
  };
}
