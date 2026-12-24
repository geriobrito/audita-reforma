import { findClassTrib, findCst } from "@audita-reforma/dados";
import type { IsoDate } from "@audita-reforma/dados";
import { formatIsoDateBr, toCalendarDate } from "../calendar-date.js";
import { calculateDeferralCents, formatCentsBrl, formatRateScale4Percent } from "../money.js";
import type { AuditFinding, AuditNotice, ParsedNfeItem, ParsedTaxSlice } from "../types.js";
import { FINDING_ACTIONS, NOTICE_ACTIONS } from "./actions.js";
import { TOLERANCE_CENTS, createSliceFinding, isCbsRecalculated } from "./tax-slice.js";
import { createNotice } from "./registry/create.js";
import { ntRule } from "./registry/nt-rules.js";
import type { NtValidation } from "./registry/nt-rules.js";
import { PERIODS, isInPeriod } from "./registry/periods.js";
import type { TaxSliceContext, TaxSliceName } from "./tax-slice.js";

interface DeferralValidations {
  /** gDif informado com CST que não admite diferimento. */
  readonly notAllowed: NtValidation;
  /** gDif ausente com CST que exige diferimento. */
  readonly missing: NtValidation;
  /** vDif diferente do recalculado. */
  readonly wrongValue: NtValidation;
}

/** NT 2025.002 v1.62, grupo UB. */
const DEFERRAL_VALIDATIONS: Record<TaxSliceName, DeferralValidations> = {
  gIBSUF: {
    notAllowed: ntRule("UB22-10"),
    missing: ntRule("UB22-20"),
    wrongValue: ntRule("UB23-10"),
  },
  gIBSMun: {
    notAllowed: ntRule("UB40-20"),
    missing: ntRule("UB40-10"),
    wrongValue: ntRule("UB42-10"),
  },
  gCBS: {
    notAllowed: ntRule("UB59-20"),
    missing: ntRule("UB59-10"),
    wrongValue: ntRule("UB61-10"),
  },
};

/**
 * Proibição de gDevTrib e data em que passou a valer em produção: IBS pelo cronograma da
 * v1.40; CBS pela v1.61 (publicada em 09/12/2026, com implantação imediata), que também
 * revogou as regras de cálculo de vDevTrib (UB62a-10 e UB63-10).
 */
const REFUND_PROHIBITIONS: Record<
  TaxSliceName,
  { readonly validation: NtValidation; readonly period: "ntAugust2026" | "cbsRefundBan" }
> = {
  gIBSUF: { validation: ntRule("UB24-10"), period: "ntAugust2026" },
  gIBSMun: { validation: ntRule("UB43-10"), period: "ntAugust2026" },
  gCBS: { validation: ntRule("UB62-10"), period: "cbsRefundBan" },
};

export interface DeferralEvaluation {
  readonly findings: readonly AuditFinding[];
  /** Diferimento a descontar do imposto; null quando falta gDif e não há como determiná-lo. */
  readonly deferralCents: number | null;
}

/**
 * Confere gDif (presença conforme o CST e vDif) e determina o diferimento a descontar.
 * O cálculo usa o pDif da nota, que buildDeferralRateNotice avisa não ter sido conferido.
 */
export function evaluateDeferral(
  context: TaxSliceContext,
  slice: ParsedTaxSlice,
  baseCents: number,
  expectedRateScale4: number,
): DeferralEvaluation {
  const { cst, ofTax } = context;
  const { deferral } = slice;
  const validations = DEFERRAL_VALIDATIONS[context.name];

  if (cst === null) {
    return { findings: [], deferralCents: deferral?.deferralCents ?? 0 };
  }

  if (!cst.flags.deferral) {
    const findings =
      deferral === null
        ? []
        : [
            createSliceFinding(context, "undueDeferral", validations.notAllowed, {
              field: "gDif",
              problem: `grupo gDif ${ofTax} informado, embora o CST ${cst.code} (${cst.description}) não admita diferimento.`,
              expected: "Grupo <gDif> não informado",
              found: "informado",
              action: FINDING_ACTIONS.undueDeferral(ofTax, cst.code),
              reference: { officialTable: "cst" },
            }),
          ];
    return { findings, deferralCents: 0 };
  }

  if (deferral === null) {
    return {
      findings: [
        createSliceFinding(context, "missingDeferral", validations.missing, {
          field: "gDif",
          problem: `grupo gDif ${ofTax} ausente, embora o CST ${cst.code} (${cst.description}) exija diferimento. Sem ele, o valor ${ofTax} não foi conferido.`,
          expected: "Grupo <gDif> preenchido",
          found: "ausente",
          action: FINDING_ACTIONS.missingDeferral(ofTax, cst.code),
          reference: { officialTable: "cst" },
        }),
      ],
      deferralCents: null,
    };
  }

  // A NT confere vDif com a alíquota efetiva declarada: um erro em pRedAliq não se repete aqui.
  const declaredRateScale4 = slice.reduction?.effectiveRateScale4 ?? slice.nominalRateScale4;
  const expectedCents = calculateDeferralCents(
    baseCents,
    declaredRateScale4,
    deferral.deferralRateScale4,
  );
  const findings: AuditFinding[] = [];
  if (Math.abs(deferral.deferralCents - expectedCents) > TOLERANCE_CENTS) {
    const expected = formatCentsBrl(expectedCents);
    const found = formatCentsBrl(deferral.deferralCents);
    findings.push(
      createSliceFinding(context, "wrongDeferral", validations.wrongValue, {
        field: "gDif.vDif",
        problem: `valor do diferimento ${ofTax} (${found}) diverge do recalculado (${expected}): base de ${formatCentsBrl(baseCents)} × alíquota de ${formatRateScale4Percent(declaredRateScale4)} × diferimento de ${formatRateScale4Percent(deferral.deferralRateScale4)}, com tolerância de R$ 0,01.`,
        expected,
        found,
        action: FINDING_ACTIONS.wrongDeferral(ofTax, expectedCents),
        cents: { expected: expectedCents, found: deferral.deferralCents },
      }),
    );
  }

  const officialCents = calculateDeferralCents(
    baseCents,
    expectedRateScale4,
    deferral.deferralRateScale4,
  );
  const withinTolerance = Math.abs(deferral.deferralCents - officialCents) <= TOLERANCE_CENTS;
  return { findings, deferralCents: withinTolerance ? deferral.deferralCents : officialCents };
}

/**
 * Avisa que o pDif do item não foi conferido. A tabela de CST diz quando há diferimento, mas nem ela
 * nem a NT trazem o percentual. Ele não é presumido em 100%: o art. 138, § 3º, da LC 214/2025
 * limita o diferimento a uma parcela dos insumos.
 */
export function buildDeferralRateNotice(item: ParsedNfeItem): AuditNotice | null {
  const details = item.ibsCbs?.details;
  const cst = findCst(item.ibsCbs?.cst ?? "");
  const classTrib = findClassTrib(item.ibsCbs?.cClassTrib ?? "");
  if (!details || !cst?.flags.deferral) {
    return null;
  }

  const getRates = (slices: readonly ParsedTaxSlice[]) =>
    slices.flatMap(({ deferral }) => (deferral !== null ? [deferral.deferralRateScale4] : []));
  const ibsRates = getRates([details.ibsUf, details.ibsMun]);
  const cbsRates = getRates(isCbsRecalculated(details) ? [details.cbs] : []);
  if (ibsRates.length === 0 && cbsRates.length === 0) {
    return null;
  }

  const tax = cbsRates.length === 0 ? "IBS" : ibsRates.length === 0 ? "CBS" : null;
  const ofTax = tax === null ? "" : tax === "IBS" ? " do IBS" : " da CBS";
  const rates = [...new Set([...ibsRates, ...cbsRates])]
    .sort((a, b) => a - b)
    .map(formatRateScale4Percent);
  const declared =
    rates.length === 1
      ? `o percentual informado na nota (${rates[0]})`
      : `os percentuais informados na nota (${rates.slice(0, -1).join(", ")} e ${rates.at(-1)})`;
  return createNotice("NFE.deferralRate", {
    itemNumber: item.itemNumber,
    group: "pDif",
    ...(tax !== null ? { tax } : {}),
    message: `Item ${item.itemNumber}: percentual de diferimento (pDif)${ofTax} não conferido. A tabela oficial exige diferimento para o CST ${cst.code}, mas não traz o percentual. O valor do diferimento e o do imposto foram recalculados com ${declared}.`,
    action: NOTICE_ACTIONS.deferralRate(
      classTrib?.cst === cst.code ? classTrib.legalBasis.lc214Article : null,
    ),
  });
}

export interface RefundEvaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
  /** Devolução a descontar do imposto. */
  readonly refundCents: number;
}

/** Aponta gDevTrib a partir da data em que a NT passou a proibi-lo; antes disso, só avisa. */
export function evaluateRefund(
  context: TaxSliceContext,
  slice: ParsedTaxSlice,
  issuedAt: IsoDate | null,
): RefundEvaluation {
  const { itemNumber, ofTax } = context;
  const { refund } = slice;
  if (refund === null) {
    return { findings: [], notices: [], refundCents: 0 };
  }

  const { validation, period } = REFUND_PROHIBITIONS[context.name];
  const since = formatIsoDateBr(PERIODS[period].start);
  const issueDate = toCalendarDate(issuedAt);

  if (!isInPeriod(period, issueDate)) {
    const reason =
      issueDate === null
        ? `a nota não tem data de emissão válida, e o grupo só é proibido a partir de ${since}`
        : `a nota foi emitida em ${formatIsoDateBr(issueDate)}, antes de o grupo ser proibido (${since})`;
    return {
      findings: [],
      notices: [
        createNotice(context.name === "gCBS" ? "CR004.earlierRefund" : "CR005.earlierRefund", {
          itemNumber,
          group: "gDevTrib",
          tax: context.name === "gCBS" ? "CBS" : "IBS",
          message: `Item ${itemNumber}: devolução de tributo (gDevTrib) ${ofTax} não conferida: ${reason}. O valor declarado foi aceito no cálculo do imposto.`,
          action: NOTICE_ACTIONS.earlierRefund,
        }),
      ],
      refundCents: refund.refundCents,
    };
  }

  return {
    findings: [
      createSliceFinding(context, "refund", validation, {
        field: "gDevTrib",
        problem: `grupo gDevTrib ${ofTax} informado, embora proibido na NF-e desde ${since}.`,
        expected: "Grupo <gDevTrib> não informado",
        found: "informado",
        action: FINDING_ACTIONS.prohibitedRefund(ofTax, since),
      }),
    ],
    notices: [],
    refundCents: 0,
  };
}
