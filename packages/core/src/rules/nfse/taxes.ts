import { findClassTrib, findCst } from "@audita-reforma/dados";
import type { ClassTribEntry, CstEntry, IsoDate } from "@audita-reforma/dados";
import {
  bpsToScale4,
  calculateEffectiveRateScale4,
  calculateExpectedTaxCents,
  formatCentsBrl,
  formatRateScale4Percent,
} from "../../money.js";
import type {
  AuditFinding,
  AuditNotice,
  ParsedNfse,
  ParsedNfseContent,
  ParsedNfseTaxSlice,
  ParsedNfseTaxes,
} from "../../types.js";
import type { TaxLegalReference } from "../legal-basis.js";
import { findStatutoryRate } from "../legal-rates.js";
import { createFinding } from "../registry/create.js";
import type { NfseFindingId, NfseSliceCondition } from "../registry/nfse-findings.js";
import { annexRejection } from "../registry/rejections.js";
import { TOLERANCE_CENTS } from "../tax-slice.js";
import type { TaxSliceName } from "../tax-slice.js";
import { NFSE_FINDING_ACTIONS, NFSE_NOTICE_ACTIONS } from "./actions.js";
import { buildCr104LegalBasis, buildCr105LegalBasis, buildCr107LegalBasis } from "./legal-basis.js";
import type { NfseLayout } from "./legal-basis.js";
import { createNfseNotice } from "./notices.js";
import type { NfseNoticeReason } from "./notices.js";

/** Campos de um tributo na NFS-e e as regras do Anexo I que os conferem, nos dois leiautes. */
interface SliceFields {
  readonly name: TaxSliceName;
  readonly get: (taxes: ParsedNfseTaxes) => ParsedNfseTaxSlice;
  /** Nome do tributo com a preposição, para compor mensagens. */
  readonly ofTax: string;
  readonly ratesPath: string;
  readonly nominalTag: "pIBSUF" | "pIBSMun" | "pCBS";
  readonly reductionTag: string;
  readonly effectiveTag: string;
  readonly valuePath: string;
  readonly valueTag: string;
  readonly rules: Readonly<Record<NfseSliceCondition | "nominal", string>>;
}

const CBS_FIELDS: SliceFields = {
  name: "gCBS",
  get: (taxes) => taxes.cbs,
  ofTax: "da CBS",
  ratesPath: "IBSCBS.valores.fed",
  nominalTag: "pCBS",
  reductionTag: "pRedAliqCBS",
  effectiveTag: "pAliqEfetCBS",
  valuePath: "IBSCBS.totCIBS.gCBS",
  valueTag: "vCBS",
  rules: {
    nominal: "E1558",
    undueReduction: "E1550",
    missingReduction: "E1551",
    wrongReduction: "E1553",
    wrongEffectiveRate: "E1554",
    value: "E1582",
  },
};

const IBS_FIELDS: readonly SliceFields[] = [
  {
    name: "gIBSUF",
    get: (taxes) => taxes.ibsUf,
    ofTax: "do IBS estadual",
    ratesPath: "IBSCBS.valores.uf",
    nominalTag: "pIBSUF",
    reductionTag: "pRedAliqUF",
    effectiveTag: "pAliqEfetUF",
    valuePath: "IBSCBS.totCIBS.gIBS.gIBSUFTot",
    valueTag: "vIBSUF",
    rules: {
      nominal: "E1539",
      undueReduction: "E1540",
      missingReduction: "E1541",
      wrongReduction: "E1557",
      wrongEffectiveRate: "E1577",
      value: "E1568",
    },
  },
  {
    name: "gIBSMun",
    get: (taxes) => taxes.ibsMun,
    ofTax: "do IBS municipal",
    ratesPath: "IBSCBS.valores.mun",
    nominalTag: "pIBSMun",
    reductionTag: "pRedAliqMun",
    effectiveTag: "pAliqEfetMun",
    valuePath: "IBSCBS.totCIBS.gIBS.gIBSMunTot",
    valueTag: "vIBSMun",
    rules: {
      nominal: "E1578",
      undueReduction: "E1545",
      missingReduction: "E1546",
      wrongReduction: "E1548",
      wrongEffectiveRate: "E1549",
      value: "E1572",
    },
  },
];

/** O leiaute guarda as alíquotas com duas casas: meio centésimo é só arredondamento. */
const RATE_TWO_DECIMALS_SCALE4 = 100;
const RATE_ROUNDING_SCALE4 = RATE_TWO_DECIMALS_SCALE4 / 2;

/** Entradas oficiais da nota; null quando a CR102 ou a CR103 já apontam o código. */
interface NoteCodes {
  readonly cst: CstEntry | null;
  readonly classTrib: ClassTribEntry | null;
}

interface SliceContext {
  readonly fields: SliceFields;
  readonly slice: ParsedNfseTaxSlice;
  readonly codes: NoteCodes;
  readonly competence: IsoDate;
  readonly layout: NfseLayout;
}

export function findNoteCodes(content: ParsedNfseContent): NoteCodes {
  const { cst: cstCode, cClassTrib } = content.declaration ?? { cst: null, cClassTrib: null };
  const cst = cstCode !== null ? (findCst(cstCode) ?? null) : null;
  const entry = cClassTrib !== null ? (findClassTrib(cClassTrib) ?? null) : null;
  return { cst, classTrib: cst !== null && entry?.cst === cst.code ? entry : null };
}

/** Redução da tabela oficial: a do cClassTrib, ou zero quando o CST não a admite. */
function findOfficialReduction({ codes: { cst, classTrib }, fields }: SliceContext): number | null {
  if (cst === null || classTrib === null) {
    return null;
  }
  return cst.flags.rateReduction
    ? bpsToScale4(fields.name === "gCBS" ? classTrib.reductionCbsBps : classTrib.reductionIbsBps)
    : 0;
}

function getFindingId(name: TaxSliceName, condition: NfseSliceCondition): NfseFindingId {
  return name === "gCBS" ? `CR104.gCBS.${condition}` : `CR105.${name}.${condition}`;
}

function createTaxFinding(
  context: SliceContext,
  condition: NfseSliceCondition,
  legal: TaxLegalReference,
  detail: Pick<AuditFinding, "field" | "message" | "expected" | "found" | "action"> &
    Partial<Pick<AuditFinding, "expectedCents" | "foundCents" | "differenceCents">>,
): AuditFinding {
  const { name, rules } = context.fields;
  const reference = {
    layout: context.layout,
    rule: rules[condition],
    legal: { issuedAt: context.competence, ...legal },
  };
  return createFinding(getFindingId(name, condition), {
    itemNumber: null,
    legalBasis: name === "gCBS" ? buildCr104LegalBasis(reference) : buildCr105LegalBasis(reference),
    rejection: annexRejection(rules[condition]),
    ...detail,
  });
}

function findNominalArticle({ fields, slice, competence }: SliceContext): string | null {
  const statutory = findStatutoryRate(fields.name, competence);
  return statutory?.rateScale4 === slice.nominalRateScale4 ? statutory.article : null;
}

/** Confere o percentual de redução e a alíquota efetiva. */
function evaluateReduction(
  context: SliceContext,
  officialScale4: number | null,
): readonly AuditFinding[] {
  const { fields, slice, codes } = context;
  const { cst, classTrib } = codes;
  const { ofTax, ratesPath, reductionTag, effectiveTag } = fields;
  const declaredScale4 = slice.reductionRateScale4;
  const field = `${ratesPath}.${reductionTag}`;
  const findings: AuditFinding[] = [];

  if (cst !== null && officialScale4 !== null) {
    const official = formatRateScale4Percent(officialScale4);
    const tableReference: TaxLegalReference = {
      hasReduction: true,
      officialTable: cst.flags.rateReduction ? "cClassTrib" : "cst",
      specificArticle: cst.flags.rateReduction
        ? (classTrib?.legalBasis.lc214Article ?? null)
        : null,
    };
    const code = classTrib?.code ?? "";
    if (cst.flags.rateReduction && declaredScale4 === null) {
      findings.push(
        createTaxFinding(context, "missingReduction", tableReference, {
          field,
          message: `Redução de alíquota ${ofTax} ausente, embora o cClassTrib ${code} tenha redução de ${official}.`,
          expected: official,
          found: "ausente",
          action: NFSE_FINDING_ACTIONS.wrongReduction(ofTax, reductionTag, code, officialScale4),
        }),
      );
    } else if (!cst.flags.rateReduction && (declaredScale4 ?? 0) > 0) {
      findings.push(
        createTaxFinding(context, "undueReduction", tableReference, {
          field,
          message: `Redução de alíquota ${ofTax} informada, embora o CST ${cst.code} (${cst.description}) não admita redução.`,
          expected: "Sem redução",
          found: formatRateScale4Percent(declaredScale4 ?? 0),
          action: NFSE_FINDING_ACTIONS.undueReduction(ofTax, cst.code),
        }),
      );
    } else if (cst.flags.rateReduction && declaredScale4 !== officialScale4) {
      findings.push(
        createTaxFinding(context, "wrongReduction", tableReference, {
          field,
          message: `Redução de alíquota ${ofTax} (${formatRateScale4Percent(declaredScale4 ?? 0)}) diverge da prevista na tabela oficial para o cClassTrib ${code} (${official}).`,
          expected: official,
          found: formatRateScale4Percent(declaredScale4 ?? 0),
          action: NFSE_FINDING_ACTIONS.wrongReduction(ofTax, reductionTag, code, officialScale4),
        }),
      );
    }
  }

  // Compara com a redução informada, para não repetir o erro de percentual. Pelo mesmo motivo, sem
  // redução informada, a alíquota cheia também é coerente.
  const expectedScale4 = calculateEffectiveRateScale4(
    slice.nominalRateScale4,
    declaredScale4 ?? officialScale4 ?? 0,
  );
  const isFullRate =
    declaredScale4 === null && slice.effectiveRateScale4 === slice.nominalRateScale4;
  if (!isFullRate && Math.abs(slice.effectiveRateScale4 - expectedScale4) > RATE_ROUNDING_SCALE4) {
    const expected = formatRateScale4Percent(expectedScale4);
    const found = formatRateScale4Percent(slice.effectiveRateScale4);
    findings.push(
      createTaxFinding(
        context,
        "wrongEffectiveRate",
        {
          nominalRateArticle: findNominalArticle(context),
          hasReduction: (declaredScale4 ?? officialScale4 ?? 0) > 0,
        },
        {
          field: `${ratesPath}.${effectiveTag}`,
          message: `Alíquota efetiva ${ofTax} (${found}) diverge da recalculada (${expected}).`,
          expected,
          found,
          action: NFSE_FINDING_ACTIONS.wrongEffectiveRate(ofTax, effectiveTag, expectedScale4),
        },
      ),
    );
  }
  return findings;
}

interface SliceEvaluation {
  readonly findings: readonly AuditFinding[];
  readonly recalculatedCents: number;
}

/** Recalcula o tributo: base × alíquota × (1 − redução oficial), sobre a base informada. */
function evaluateValue(
  context: SliceContext,
  baseCents: number,
  officialScale4: number | null,
): SliceEvaluation {
  const { fields, slice } = context;
  const { ofTax, valuePath, valueTag } = fields;
  const reductionScale4 = officialScale4 ?? slice.reductionRateScale4 ?? 0;
  const exactScale4 = calculateEffectiveRateScale4(slice.nominalRateScale4, reductionScale4);
  const roundedScale4 =
    Math.round(exactScale4 / RATE_TWO_DECIMALS_SCALE4) * RATE_TWO_DECIMALS_SCALE4;
  const expectedCents = calculateExpectedTaxCents({
    baseCents,
    baseReductionCents: 0,
    // O emitente pode ter usado a alíquota efetiva já arredondada, como o leiaute a guarda.
    effectiveRateScale4: slice.effectiveRateScale4 === roundedScale4 ? roundedScale4 : exactScale4,
    deferralCents: 0,
    refundCents: 0,
  });
  const differenceCents = slice.valueCents - expectedCents;
  if (Math.abs(differenceCents) <= TOLERANCE_CENTS) {
    return { findings: [], recalculatedCents: expectedCents };
  }
  const expected = formatCentsBrl(expectedCents);
  const found = formatCentsBrl(slice.valueCents);
  return {
    recalculatedCents: expectedCents,
    findings: [
      createTaxFinding(
        context,
        "value",
        {
          nominalRateArticle: findNominalArticle(context),
          hasReduction: reductionScale4 > 0,
          differenceCents,
        },
        {
          field: `${valuePath}.${valueTag}`,
          message: `Valor ${ofTax} (${found}) diverge do recalculado (${expected}) em ${formatCentsBrl(Math.abs(differenceCents))}, acima da tolerância de R$ 0,01.`,
          expected,
          found,
          expectedCents,
          foundCents: slice.valueCents,
          differenceCents,
          action: NFSE_FINDING_ACTIONS.wrongTaxValue(ofTax, valueTag, expectedCents),
        },
      ),
    ],
  };
}

/**
 * Tipos de alíquota da tabela oficial que são só de regimes específicos (LC 214/2025, arts. 172 a
 * 307). Em 2026, a lei aplica a eles as mesmas alíquotas (art. 348, III, "b"). A alíquota fixa não
 * entra: é a das operações com imóveis dos arts. 485 a 487, que têm regra própria.
 */
const SPECIFIC_REGIME_RATE_TYPES: ReadonlySet<string> = new Set([
  "Uniforme setorial",
  "Uniforme nacional (referência)",
]);

/** Por que a alíquota diferente não é erro. No regime específico, é aviso; no resto, não conferido. */
function explainRateNotice(
  { code, rateType }: ClassTribEntry,
  environmentType: string | null,
): Pick<NfseNoticeReason, "id" | "reason"> {
  if (environmentType !== "1") {
    return { id: "nominalRate", reason: "A nota não é do ambiente de produção." };
  }
  return SPECIFIC_REGIME_RATE_TYPES.has(rateType)
    ? {
        id: "specificRegimeRate",
        reason: `Em 2026, a lei aplica essa alíquota também aos regimes específicos (LC 214/2025, art. 348, III, "b"). É aviso, e não erro, porque a tabela oficial não traz a alíquota do cClassTrib ${code}, que não usa a padrão.`,
      }
    : {
        id: "nominalRate",
        reason: `O cClassTrib ${code} não usa a alíquota padrão, e a tabela oficial não traz a dele.`,
      };
}

/** CR107 — Alíquota nominal diferente da que a lei fixa para 2026. */
function evaluateNominalRate(
  context: SliceContext,
  environmentType: string | null,
): { readonly finding?: AuditFinding; readonly notice?: AuditNotice } {
  const { fields, slice, codes, competence, layout } = context;
  const { classTrib } = codes;
  const statutory = findStatutoryRate(fields.name, competence);
  // Código inválido já é erro da CR102 ou da CR103.
  if (
    classTrib === null ||
    statutory === null ||
    slice.nominalRateScale4 === statutory.rateScale4
  ) {
    return {};
  }
  const { ofTax, nominalTag, ratesPath, rules } = fields;
  const tax = fields.name === "gCBS" ? "CBS" : "IBS";
  const expected = formatRateScale4Percent(statutory.rateScale4);
  const found = formatRateScale4Percent(slice.nominalRateScale4);
  const mismatch = `Alíquota nominal ${ofTax} (${found}) diferente da prevista (${expected}: LC 214/2025, ${statutory.article})`;
  const calculation = "O valor do imposto foi calculado com a alíquota informada na nota.";
  if (classTrib.rateType === "Padrão" && environmentType === "1") {
    return {
      finding: createFinding(`CR107.${nominalTag}`, {
        itemNumber: null,
        field: `${ratesPath}.${nominalTag}`,
        message: `${mismatch}. ${calculation}`,
        expected,
        found,
        legalBasis: buildCr107LegalBasis({
          layout,
          tax,
          article: statutory.article,
          rule: rules.nominal,
        }),
        action: NFSE_FINDING_ACTIONS.wrongNominalRate(ofTax, nominalTag, statutory.rateScale4),
        rejection: annexRejection(rules.nominal),
      }),
    };
  }
  const { id, reason } = explainRateNotice(classTrib, environmentType);
  return {
    notice: createNfseNotice({
      id,
      group: nominalTag,
      tax,
      reason: mismatch,
      after: `${reason} ${calculation}`,
      action: NFSE_NOTICE_ACTIONS.unexpectedRate(ofTax, statutory.rateScale4),
    }),
  };
}

export interface NfseTaxEvaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
  /** null quando o tributo não foi recalculado. */
  readonly recalculated: { readonly IBS: number | null; readonly CBS: number | null };
}

const NOT_RECALCULATED = { IBS: null, CBS: null } as const;

/** CST sem tributação: não há o que recalcular, e valor positivo não tem explicação na nota. */
function evaluateUntaxed(cst: CstEntry, content: ParsedNfseContent): NfseTaxEvaluation {
  const { taxes, hasIncompleteTaxes } = content;
  const hasValue =
    taxes !== null &&
    [taxes.ibsUf, taxes.ibsMun, taxes.cbs].some(({ valueCents }) => valueCents > 0);
  if (!hasValue && !hasIncompleteTaxes) {
    return { findings: [], notices: [], recalculated: { IBS: 0, CBS: 0 } };
  }
  return {
    findings: [],
    notices: [
      createNfseNotice({
        id: "untaxedValue",
        group: "gIBSCBS",
        reason: `A nota traz ${hasValue ? "IBS ou CBS maior que zero" : "parte dos campos de base, alíquota e valor"}, mas o CST ${cst.code} (${cst.description}) não tem tributação`,
        after: "Os valores não foram conferidos.",
        action: NFSE_NOTICE_ACTIONS.untaxedValue,
      }),
    ],
    recalculated: NOT_RECALCULATED,
  };
}

function buildPartialNotices(content: ParsedNfseContent, codes: NoteCodes): readonly AuditNotice[] {
  const { cst, classTrib } = codes;
  const notices: AuditNotice[] = [];
  if (content.hasPresumedCredit) {
    notices.push(
      createNfseNotice({
        id: "presumedCredit",
        group: "cCredPres",
        reason: "A nota informa crédito presumido, que esta versão não confere na NFS-e",
        action: NFSE_NOTICE_ACTIONS.presumedCredit,
      }),
    );
  }
  if (
    cst?.flags.creditTransfer === true ||
    cst?.flags.competenceAdjustment === true ||
    classTrib?.flags.creditReversal === true
  ) {
    notices.push(
      createNfseNotice({
        id: "creditOperation",
        group: "cClassTrib",
        reason: `O ${classTrib !== null ? `cClassTrib ${classTrib.code}` : `CST ${cst?.code ?? ""}`} envolve transferência, ajuste ou estorno de crédito, que esta versão não confere na NFS-e`,
        action: NFSE_NOTICE_ACTIONS.creditOperation,
      }),
    );
  }
  return notices;
}

/**
 * CR104 (CBS), CR105 (IBS) e CR107 (alíquotas nominais). Diferimento, tributação regular e operação
 * com a Zona Franca de Manaus não têm como ser recalculados só com a nota e geram aviso.
 */
export function evaluateNfseTaxes(
  nfse: ParsedNfse,
  content: ParsedNfseContent,
  competence: IsoDate,
  layout: NfseLayout,
): NfseTaxEvaluation {
  const { taxes, declaration } = content;
  const codes = findNoteCodes(content);
  const { cst, classTrib } = codes;
  const partialNotices = buildPartialNotices(content, codes);
  if (cst !== null && !cst.flags.requiresTaxation) {
    const untaxed = evaluateUntaxed(cst, content);
    return { ...untaxed, notices: [...partialNotices, ...untaxed.notices] };
  }
  if (taxes === null) {
    return { findings: [], notices: partialNotices, recalculated: NOT_RECALCULATED };
  }
  if (classTrib?.flags.regularTaxation === true || declaration?.hasRegularTaxation === true) {
    return {
      findings: [],
      notices: [
        ...partialNotices,
        createNfseNotice({
          id: "regularTaxation",
          group: "gTribRegular",
          reason:
            "A nota é de operação com tributação regular informada à parte (gTribRegular), que esta versão não confere na NFS-e",
          action: NFSE_NOTICE_ACTIONS.regularTaxation,
        }),
      ],
      recalculated: NOT_RECALCULATED,
    };
  }

  const findings: AuditFinding[] = [];
  const notices: AuditNotice[] = [...partialNotices];
  const slices = [taxes.ibsUf, taxes.ibsMun, taxes.cbs];
  const hasDeferral =
    cst?.flags.deferral === true ||
    declaration?.hasDeferral === true ||
    slices.some(({ deferralCents }) => deferralCents > 0);
  const isCbsUnknown = declaration?.hasFreeTradeZoneFlag === true;
  if (hasDeferral) {
    notices.push(
      createNfseNotice({
        id: "deferral",
        group: "pDif",
        before: "Valores de IBS e CBS não conferidos: ",
        reason: "a operação tem diferimento, e as tabelas oficiais não trazem o percentual dele",
        action: NFSE_NOTICE_ACTIONS.deferral,
      }),
    );
  }
  if (isCbsUnknown) {
    notices.push(
      createNfseNotice({
        id: "freeTradeZone",
        group: "indZFMALC",
        tax: "CBS",
        before: "CBS não conferida: ",
        reason:
          "a nota indica operação com a Zona Franca de Manaus ou área de livre comércio (indZFMALC), que pode ter alíquota zero",
        action: NFSE_NOTICE_ACTIONS.freeTradeZone,
      }),
    );
  }

  const evaluate = (fields: SliceFields): number | null => {
    const context: SliceContext = { fields, slice: fields.get(taxes), codes, competence, layout };
    const officialScale4 = findOfficialReduction(context);
    findings.push(...evaluateReduction(context, officialScale4));
    const nominal = evaluateNominalRate(context, nfse.document.environmentType ?? null);
    if (nominal.finding) {
      findings.push(nominal.finding);
    }
    if (nominal.notice) {
      notices.push(nominal.notice);
    }
    if (hasDeferral) {
      return null;
    }
    const value = evaluateValue(context, taxes.baseCents, officialScale4);
    findings.push(...value.findings);
    return value.recalculatedCents;
  };

  const cbsCents = isCbsUnknown ? null : evaluate(CBS_FIELDS);
  const ibsParts = IBS_FIELDS.map(evaluate).filter((cents) => cents !== null);
  return {
    findings,
    notices,
    recalculated: {
      IBS:
        ibsParts.length === IBS_FIELDS.length
          ? ibsParts.reduce((sum, cents) => sum + cents, 0)
          : null,
      CBS: cbsCents,
    },
  };
}
