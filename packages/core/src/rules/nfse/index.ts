import { getManifest } from "@audita-reforma/dados";
import type {
  AuditFinding,
  AuditNotice,
  AuditResult,
  ParseOptions,
  ParsedIbsCbsDetails,
  ParsedNfse,
  ParsedNfseDeclaration,
  ParsedNfseTaxSlice,
  ParsedNfseTaxes,
  ParsedTaxSlice,
} from "../../types.js";
import { parseNfseXml } from "../../xml/nfse-extractor.js";
import { CORE_VERSION } from "../core-version.js";
import { summarizeTaxes } from "../tax-summary.js";
import { listUnrecognizedTags } from "../unrecognized-tags.js";
import { NFSE_NOTICE_ACTIONS } from "./actions.js";
import { evaluateCr108 } from "./base.js";
import { evaluateCr102, evaluateCr103 } from "./codes.js";
import { evaluateCr101 } from "./cr101.js";
import type { NfseEvaluation } from "./cr101.js";
import { evaluateCr109 } from "./nbs.js";
import { createNfseNotice } from "./notices.js";
import { findOutOfScopeNotices } from "./scope.js";
import { evaluateNfseTaxes } from "./taxes.js";
import type { NfseTaxEvaluation } from "./taxes.js";
import { evaluateCr106 } from "./totals.js";

function toTaxSlice(slice: ParsedNfseTaxSlice): ParsedTaxSlice {
  return {
    nominalRateScale4: slice.nominalRateScale4,
    deferral:
      slice.deferralCents > 0
        ? { deferralRateScale4: 0, deferralCents: slice.deferralCents }
        : null,
    refund: null,
    reduction: {
      reductionRateScale4: slice.reductionRateScale4 ?? 0,
      effectiveRateScale4: slice.effectiveRateScale4,
    },
    valueCents: slice.valueCents,
  };
}

/** Valores da NFS-e no formato do resumo por tributo, comum aos dois documentos. */
function toSummaryDetails(taxes: ParsedNfseTaxes): ParsedIbsCbsDetails {
  return {
    baseCents: taxes.baseCents,
    hasBaseReduction: false,
    baseReductionIbsCents: 0,
    baseReductionCbsCents: 0,
    ibsUf: toTaxSlice(taxes.ibsUf),
    ibsMun: toTaxSlice(taxes.ibsMun),
    ibsTotalCents: taxes.ibsTotalCents,
    cbs: toTaxSlice(taxes.cbs),
    hasTribRegular: false,
    hasCbsTransition408: false,
    hasCbsAlcZfm: false,
  };
}

function buildUnrecognizedTagsNotice(tags: readonly string[]): readonly AuditNotice[] {
  return tags.length === 0
    ? []
    : [
        createNfseNotice({
          id: "unrecognizedTags",
          group: "naoReconhecido",
          reason: `A NFS-e tem, nos grupos de IBS e CBS, tags que os leiautes 1.01 e 1.02 não preveem: ${listUnrecognizedTags(tags)}`,
          after: "O conteúdo delas não foi conferido.",
          action: NFSE_NOTICE_ACTIONS.unrecognizedTags,
        }),
      ];
}

/** Nota com os valores calculados, mas sem os códigos que o emitente declara. */
const MISSING_DECLARATION: Pick<ParsedNfseDeclaration, "cst" | "cClassTrib"> = {
  cst: null,
  cClassTrib: null,
};

/**
 * Confere uma NFS-e nacional do regime regular, com competência de 2026 (regras CR101 a CR109). Fora
 * desse escopo, a nota sai só com avisos NOT_CHECKED.
 */
export function auditParsedNfse(nfse: ParsedNfse): AuditResult {
  const { content, layout } = nfse;
  const findings: AuditFinding[] = [];
  const notices: AuditNotice[] = [...findOutOfScopeNotices(nfse)];
  const competence = nfse.document.competenceDate ?? null;
  const isInScope =
    notices.length === 0 && content !== null && layout !== null && competence !== null;
  let recalculated: NfseTaxEvaluation["recalculated"] = { IBS: null, CBS: null };

  const add = (evaluation: NfseEvaluation): void => {
    findings.push(...evaluation.findings);
    notices.push(...evaluation.notices);
  };
  if (isInScope) {
    add(evaluateCr101(nfse, content, layout));
    if (content.declaration !== null || content.hasCalculatedGroup) {
      const declaration = content.declaration ?? MISSING_DECLARATION;
      findings.push(
        ...evaluateCr102(declaration, competence, layout),
        ...evaluateCr103(declaration, competence, layout),
      );
    }
    const taxEvaluation = evaluateNfseTaxes(nfse, content, competence, layout);
    add(taxEvaluation);
    recalculated = taxEvaluation.recalculated;
    findings.push(...evaluateCr106(content, layout));
    add(evaluateCr108(content, layout));
    findings.push(...evaluateCr109(nfse, content.declaration, competence, layout));
    notices.push(...buildUnrecognizedTagsNotice(content.unrecognizedTags));
  }

  const errorCount = findings.filter(({ severity }) => severity === "error").length;
  const taxes = content?.taxes ?? null;
  return {
    coreVersion: CORE_VERSION,
    document: nfse.document,
    dataManifestVersion: getManifest().schemaVersion,
    summary: {
      totalItems: 1,
      checkedItems: isInScope ? 1 : 0,
      findingsCount: findings.length,
      errorCount,
      warningCount: findings.length - errorCount,
      noticesCount: notices.length,
      isValid: errorCount === 0,
    },
    findings,
    notices,
    taxes: summarizeTaxes(
      taxes === null ? [] : [toSummaryDetails(taxes)],
      taxes === null ? { IBS: [], CBS: [] } : { IBS: [recalculated.IBS], CBS: [recalculated.CBS] },
      findings,
      notices,
    ),
  };
}

export function auditNfseXml(xmlInput: string, options?: ParseOptions): AuditResult {
  return auditParsedNfse(parseNfseXml(xmlInput, options));
}
