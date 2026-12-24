import { bpsToScale4, calculateEffectiveRateScale4, formatRateScale4Percent } from "../money.js";
import type { AuditFinding, ParsedGovPurchase, ParsedTaxSlice } from "../types.js";
import { FINDING_ACTIONS } from "./actions.js";
import { createSliceFinding } from "./tax-slice.js";
import type { NtValidation, TaxSliceContext, TaxSliceName } from "./tax-slice.js";

interface ReductionValidations {
  /** gRed informado com CST que não admite redução. */
  readonly notAllowed: NtValidation;
  /** gRed ausente com CST que exige redução ou em compra governamental. */
  readonly missing: NtValidation;
  /** pRedAliq diferente do previsto para o cClassTrib. */
  readonly wrongRate: NtValidation;
  /** pAliqEfet diferente da recalculada. */
  readonly wrongEffectiveRate: NtValidation;
}

/** NT 2025.002 v1.62, grupo UB. */
const REDUCTION_VALIDATIONS: Record<TaxSliceName, ReductionValidations> = {
  gIBSUF: {
    notAllowed: { rejection: "1032", rule: "UB26-10" },
    missing: { rejection: "1033", rule: "UB26-20" },
    wrongRate: { rejection: "1034", rule: "UB27-10" },
    wrongEffectiveRate: { rejection: "1035", rule: "UB28-10" },
  },
  gIBSMun: {
    notAllowed: { rejection: "1007", rule: "UB45-10" },
    missing: { rejection: "1074", rule: "UB45-20" },
    wrongRate: { rejection: "1046", rule: "UB46-10" },
    wrongEffectiveRate: { rejection: "1047", rule: "UB47-10" },
  },
  gCBS: {
    notAllowed: { rejection: "1028", rule: "UB64-10" },
    missing: { rejection: "1079", rule: "UB64-20" },
    wrongRate: { rejection: "1063", rule: "UB65-10" },
    wrongEffectiveRate: { rejection: "1064", rule: "UB66-10" },
  },
};

export interface RateReductionEvaluation {
  readonly findings: readonly AuditFinding[];
  /** Alíquota que deveria incidir, com a redução oficial e o redutor de compra governamental. */
  readonly expectedRateScale4: number;
}

/**
 * Percentual oficial de redução, vindo do pacote de dados: o do cClassTrib quando o CST exige
 * redução, zero quando não a admite. null quando as tabelas não permitem determiná-lo.
 */
function findOfficialReductionScale4(context: TaxSliceContext): number | null {
  const { cst, classTrib } = context;
  if (cst === null || classTrib === null) {
    return null;
  }
  if (!cst.flags.rateReduction) {
    return 0;
  }
  return bpsToScale4(
    context.name === "gCBS" ? classTrib.reductionCbsBps : classTrib.reductionIbsBps,
  );
}

/** Confere gRed (presença, pRedAliq e pAliqEfet) e determina a alíquota esperada do tributo. */
export function evaluateRateReduction(
  context: TaxSliceContext,
  slice: ParsedTaxSlice,
  govPurchase: ParsedGovPurchase | null,
): RateReductionEvaluation {
  const { cst, classTrib, ofTax } = context;
  const { reduction } = slice;
  const validations = REDUCTION_VALIDATIONS[context.name];
  const govReductionScale4 = govPurchase?.reductionRateScale4 ?? 0;
  const officialScale4 = findOfficialReductionScale4(context);
  const findings: AuditFinding[] = [];

  const cstReference = { officialTable: "cst" } as const;
  const classTribReference = {
    officialTable: "cClassTrib",
    specificArticle: classTrib?.legalBasis.lc214Article ?? null,
  } as const;

  if (cst !== null && reduction === null && (cst.flags.rateReduction || govPurchase !== null)) {
    findings.push(
      createSliceFinding(context, validations.missing, {
        field: "gRed",
        problem: cst.flags.rateReduction
          ? `grupo gRed ${ofTax} ausente, embora o CST ${cst.code} (${cst.description}) exija redução de alíquota.`
          : `grupo gRed ${ofTax} ausente, embora seja obrigatório em compra governamental.`,
        expected:
          officialScale4 !== null
            ? `Grupo <gRed> com pRedAliq de ${formatRateScale4Percent(officialScale4)}`
            : "Grupo <gRed> preenchido",
        found: "ausente",
        action: cst.flags.rateReduction
          ? FINDING_ACTIONS.missingReduction(
              ofTax,
              classTrib !== null && officialScale4 !== null
                ? { classTrib: classTrib.code, rateScale4: officialScale4 }
                : null,
            )
          : FINDING_ACTIONS.missingGovReduction(ofTax, officialScale4),
        reference: classTrib !== null ? classTribReference : cstReference,
        legalScope: "reduction",
      }),
    );
  }

  if (cst !== null && reduction !== null) {
    if (!cst.flags.rateReduction && govPurchase === null) {
      findings.push(
        createSliceFinding(context, validations.notAllowed, {
          field: "gRed",
          problem: `grupo gRed ${ofTax} informado, embora o CST ${cst.code} (${cst.description}) não admita redução de alíquota.`,
          expected: "Grupo <gRed> não informado",
          found: "informado",
          action: FINDING_ACTIONS.undueReduction(ofTax, cst.code),
          reference: cstReference,
          legalScope: "reduction",
        }),
      );
    } else if (officialScale4 !== null && reduction.reductionRateScale4 !== officialScale4) {
      const declared = formatRateScale4Percent(reduction.reductionRateScale4);
      const official = formatRateScale4Percent(officialScale4);
      findings.push(
        createSliceFinding(context, validations.wrongRate, {
          field: "gRed.pRedAliq",
          problem: `redução de alíquota ${ofTax} (${declared}) diverge da prevista na tabela oficial para o cClassTrib ${classTrib?.code ?? ""} (${official}).`,
          expected: official,
          found: declared,
          action: FINDING_ACTIONS.wrongReduction(ofTax, classTrib?.code ?? "", officialScale4),
          reference: classTribReference,
          legalScope: "reduction",
        }),
      );
    }
  }

  // A NT confere pAliqEfet contra o pRedAliq declarado: o erro de percentual não se repete aqui.
  if (reduction !== null) {
    const expectedEffective = calculateEffectiveRateScale4(
      slice.nominalRateScale4,
      reduction.reductionRateScale4,
      govReductionScale4,
    );
    if (reduction.effectiveRateScale4 !== expectedEffective) {
      const declared = formatRateScale4Percent(reduction.effectiveRateScale4);
      const expected = formatRateScale4Percent(expectedEffective);
      findings.push(
        createSliceFinding(context, validations.wrongEffectiveRate, {
          field: "gRed.pAliqEfet",
          problem: `alíquota efetiva ${ofTax} (${declared}) diverge da recalculada (${expected}).`,
          expected,
          found: declared,
          action: FINDING_ACTIONS.wrongEffectiveRate(
            ofTax,
            expectedEffective,
            govPurchase !== null,
          ),
          legalScope: "effectiveRate",
        }),
      );
    }
  }

  return {
    findings,
    expectedRateScale4: calculateEffectiveRateScale4(
      slice.nominalRateScale4,
      officialScale4 ?? reduction?.reductionRateScale4 ?? 0,
      govReductionScale4,
    ),
  };
}
