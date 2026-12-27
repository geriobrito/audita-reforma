import { getManifest } from "@audita-reforma/dados";
import { toCalendarDate } from "../calendar-date.js";
import { describeConfirmations, listConfirmations } from "../context/effects.js";
import type { AnswerUse } from "../context/effects.js";
import { REGIME_CONFLICT_OUTCOME, findNfeRegimeConflict } from "../context/issuer-regime.js";
import type { NoteAnswers } from "../context/questions.js";
import type {
  AuditFinding,
  AuditNotice,
  AuditResult,
  ParseOptions,
  ParsedNfe,
  SpecialIbsCbsGroup,
  TaxName,
} from "../types.js";
import { parseNfeXml } from "../xml/nfe-extractor.js";
import { evaluateCr001 } from "./cr001.js";
import { evaluateCr002 } from "./cr002.js";
import { evaluateCr003 } from "./cr003.js";
import { evaluateCr004 } from "./cr004.js";
import { evaluateCr005 } from "./cr005.js";
import { evaluateCr006 } from "./cr006.js";
import { evaluateCr007 } from "./cr007.js";
import { NOTICE_ACTIONS } from "./actions.js";
import { CORE_VERSION } from "./core-version.js";
import { buildBaseReductionNotice } from "./base-reduction.js";
import { buildDeferralRateNotice } from "./deferral-refund.js";
import { createNotice } from "./registry/create.js";
import { evaluateSimplesDocument } from "./simples.js";
import { isRegularGroupMisplaced } from "./simples-regime.js";
import { evaluateSimplesTotals } from "./simples-totals.js";
import { summarizeTaxes } from "./tax-summary.js";
import { isIbsCbsContentUnchecked } from "./undue-ibscbs.js";
import { buildUnrecognizedTagsNotices } from "./unrecognized-tags.js";

const SPECIAL_GROUP_LABELS: Record<SpecialIbsCbsGroup, string> = {
  gIBSCBSMono: "tributação monofásica (gIBSCBSMono)",
  gTransfCred: "transferência de crédito (gTransfCred)",
  gAjusteCompet: "ajuste de competência (gAjusteCompet)",
  gTribSN: "tributação no Simples Nacional (gTribSN)",
  gCredPresIBSZFM: "crédito presumido IBS ZFM (gCredPresIBSZFM)",
  gTribRegular: "tributação regular complementar (gTribRegular)",
  gALCZFMCBS: "regime específico ALC/ZFM da CBS (gALCZFMCBS)",
  indTransicao408: "regra de transição do art. 408 da LC 214/2025 (indTransicao408)",
  gEstornoCred: "estorno de crédito (gEstornoCred)",
  gTribCompraGov: "tributação de compra governamental (gTribCompraGov)",
};

/** Grupos especiais que só existem em um dos tributos. */
const SPECIAL_GROUP_TAXES: Partial<Record<SpecialIbsCbsGroup, TaxName>> = {
  gCredPresIBSZFM: "IBS",
  gALCZFMCBS: "CBS",
  indTransicao408: "CBS",
};

/** Grupo do item que corresponde a cada grupo de total ainda não conferido. */
const UNCHECKED_TOTAL_GROUPS = { gMono: "gIBSCBSMono" } as const;

/** Para aplicar confirmações do usuário, use `auditXml`, que confere o alcance e a trava dos erros. */
export function auditParsedNfe(nfe: ParsedNfe): AuditResult {
  return auditNfeWithAnswers(nfe, {});
}

export function auditNfeWithAnswers(nfe: ParsedNfe, answers: NoteAnswers): AuditResult {
  const findings: AuditFinding[] = [];
  const notices: AuditNotice[] = [];
  const uses: AnswerUse[] = [];

  const issuedAt = toCalendarDate(nfe.document.issuedAt);
  if (issuedAt === null) {
    notices.push(
      createNotice("NFE.invalidIssueDate", {
        itemNumber: null,
        group: "dhEmi",
        message:
          "Data de emissão (dhEmi) ausente ou inválida. Sem ela, não foram conferidas a vigência do CST e do cClassTrib nem as demais regras que dependem da data.",
        action: NOTICE_ACTIONS.invalidIssueDate,
      }),
    );
  }

  // IBSCBS que não deveria estar na nota: a CR001 aponta o grupo, sempre como aviso, e o
  // conteúdo dele e os totais não são conferidos.
  const isContentUnchecked =
    isIbsCbsContentUnchecked(nfe.document) && nfe.items.some((item) => item.ibsCbs !== null);

  const isRegularMisplaced = isRegularGroupMisplaced(nfe.document);

  let checkedItems = 0;
  const recalculated = { IBS: [] as (number | null)[], CBS: [] as (number | null)[] };

  for (const item of nfe.items) {
    checkedItems += 1;

    if (isContentUnchecked) {
      const undue = evaluateCr001(item, nfe.document, answers);
      findings.push(...undue.findings);
      notices.push(...undue.notices);
      uses.push(...(undue.uses ?? []));
      if (item.ibsCbs?.details) {
        recalculated.IBS.push(null);
        recalculated.CBS.push(null);
      }
      continue;
    }

    if (item.ibsCbs) {
      // gTribSN tem avisos próprios, conforme o regime declarado (evaluateSimplesItem).
      for (const group of item.ibsCbs.specialGroups.filter((name) => name !== "gTribSN")) {
        const tax = SPECIAL_GROUP_TAXES[group];
        notices.push(
          createNotice("NFE.specialGroup", {
            itemNumber: item.itemNumber,
            group,
            ...(tax !== undefined ? { tax } : {}),
            message: `Item ${item.itemNumber}: contém ${SPECIAL_GROUP_LABELS[group]}, ainda não recalculado automaticamente por esta versão do núcleo.`,
            action: NOTICE_ACTIONS.specialGroup(SPECIAL_GROUP_LABELS[group]),
          }),
        );
      }
      notices.push(
        ...buildUnrecognizedTagsNotices(
          item.itemNumber,
          "IBSCBS",
          item.ibsCbs.unrecognizedTags ?? [],
        ),
      );
    }

    const cr001 = evaluateCr001(item, nfe.document, answers);
    findings.push(...cr001.findings);
    notices.push(...cr001.notices);
    uses.push(...(cr001.uses ?? []));

    findings.push(...evaluateCr002(item, issuedAt));
    findings.push(...evaluateCr003(item, issuedAt));
    if (isRegularMisplaced) {
      if (item.ibsCbs?.details) {
        recalculated.IBS.push(null);
        recalculated.CBS.push(null);
      }
      continue;
    }
    const cr004 = evaluateCr004(item, nfe.document);
    findings.push(...cr004.findings);
    notices.push(...cr004.notices);

    const cr005 = evaluateCr005(item, nfe.document);
    findings.push(...cr005.findings);
    notices.push(...cr005.notices);

    const declaredValueNotices = [
      buildDeferralRateNotice(item),
      buildBaseReductionNotice(item, {
        IBS: cr005.recalculatedCents !== null,
        CBS: cr004.recalculatedCents !== null,
      }),
    ];
    notices.push(...declaredValueNotices.filter((notice) => notice !== null));

    if (item.ibsCbs?.details) {
      recalculated.IBS.push(cr005.recalculatedCents);
      recalculated.CBS.push(cr004.recalculatedCents);
    }
  }

  if (!isContentUnchecked) {
    if (!isRegularMisplaced) {
      const cr007 = evaluateCr007(nfe);
      findings.push(...cr007.findings);
      notices.push(...cr007.notices);
    }
    notices.push(...evaluateSimplesDocument(nfe));
    for (const totalGroup of nfe.totals?.uncheckedGroups ?? []) {
      const group = UNCHECKED_TOTAL_GROUPS[totalGroup];
      // Com o grupo no item, o aviso do item já diz que ele não foi recalculado.
      if (!nfe.items.some((item) => item.ibsCbs?.specialGroups.includes(group))) {
        notices.push(
          createNotice("NFE.monophasicTotal", {
            itemNumber: null,
            group,
            message: `Totais da nota: o grupo ${totalGroup} de IBSCBSTot foi informado, mas nenhum item tem ${SPECIAL_GROUP_LABELS[group]}. O total não foi conferido.`,
            action: NOTICE_ACTIONS.specialGroupTotal(SPECIAL_GROUP_LABELS[group]),
          }),
        );
      }
    }
    notices.push(
      ...buildUnrecognizedTagsNotices(null, "IBSCBSTot", nfe.totals?.unrecognizedTags ?? []),
    );
    // Sem gTribSN nos itens, o total "a mais" (1276) é a mesma falta que a CR001 já aponta.
    const isSimplesGroupMissing = findings.some(({ field }) => field === "IBSCBS.gTribSN");
    const simplesTotals =
      isSimplesGroupMissing && !nfe.items.some((item) => item.ibsCbs?.simplesTaxes)
        ? { findings: [], notices: [] }
        : evaluateSimplesTotals(nfe);
    findings.push(...evaluateCr006(nfe), ...simplesTotals.findings);
    notices.push(...simplesTotals.notices);
  }

  const regimeConflict = findNfeRegimeConflict(nfe.document, answers);
  if (regimeConflict !== null) {
    uses.push({ question: "issuerRegime", effect: "conflict" });
    notices.push(
      createNotice("NFE.regimeConflict", {
        itemNumber: null,
        group: "CRT",
        message: `${regimeConflict}. ${REGIME_CONFLICT_OUTCOME}`,
        action: NOTICE_ACTIONS.regimeConflict,
      }),
    );
  }
  const confirmations = listConfirmations(answers, uses, nfe.document);

  const errorCount = findings.filter((item) => item.severity === "error").length;
  const warningCount = findings.filter((item) => item.severity === "warning").length;

  return {
    coreVersion: CORE_VERSION,
    document: nfe.document,
    dataManifestVersion: getManifest().schemaVersion,
    summary: {
      totalItems: nfe.items.length,
      checkedItems,
      findingsCount: findings.length,
      errorCount,
      warningCount,
      noticesCount: notices.length,
      isValid: errorCount === 0,
    },
    findings: describeConfirmations(findings, answers),
    notices,
    taxes: summarizeTaxes(
      nfe.items.flatMap((item) => item.ibsCbs?.details ?? []),
      recalculated,
      findings,
      notices,
    ),
    ...(confirmations.length > 0 ? { confirmations } : {}),
  };
}

export function auditNfeXml(xmlInput: string, options?: ParseOptions): AuditResult {
  const parsed = parseNfeXml(xmlInput, options);
  return auditParsedNfe(parsed);
}

export {
  CORE_VERSION,
  evaluateCr001,
  evaluateCr002,
  evaluateCr003,
  evaluateCr004,
  evaluateCr005,
  evaluateCr006,
  evaluateCr007,
};
