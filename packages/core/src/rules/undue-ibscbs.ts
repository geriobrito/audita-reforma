import type { IsoDate } from "@audita-reforma/dados";
import type { AuditFinding, AuditNotice, ParsedNfeDocumentMeta } from "../types.js";
import { FINDING_ACTIONS, NOTICE_ACTIONS } from "./actions.js";
import { buildUndueIbsCbsLegalBasis } from "./legal-basis.js";
import { createFinding, createNotice } from "./registry/create.js";
import type { NoticeId } from "./registry/create.js";
import { ntRule } from "./registry/nt-rules.js";
import { isInPeriod } from "./registry/periods.js";
import { sefazRejection } from "./registry/rejections.js";
import { buildContext, findUnusableTags } from "./requirement-context.js";
import type { RequirementContext } from "./requirement-context.js";

type UndueReason = "adjustment" | "mei";

/** Por que a proibição não pode ser afirmada, e a entrada do registro correspondente. */
interface Doubt {
  readonly id: NoticeId;
  readonly text: string;
}

/**
 * Situação do grupo IBSCBS informado: admitido, de proibição incerta, de MEI ou indevido.
 *
 * O MEI é só aviso (decisão do mantenedor, 23/12/2026): a Resolução CGSN nº 140 o dispensa de
 * destacar, e dispensa não é proibição; o "não deve informar" está só na NT 2026.005, sem rejeição.
 */
type UndueStatus =
  | { readonly kind: "allowed" }
  | {
      readonly kind: "uncertain";
      readonly id: NoticeId;
      readonly message: string;
      readonly action: string;
    }
  | { readonly kind: "mei"; readonly issuedAt: IsoDate }
  | { readonly kind: "undue"; readonly issuedAt: IsoDate };

const ALLOWED: UndueStatus = { kind: "allowed" };
const REASON_LABELS: Record<UndueReason, string> = {
  adjustment: "NF-e de ajuste (finNFe=3)",
  mei: "NF-e de MEI (CRT=4)",
};

/** Motivo pelo qual a proibição não pode ser afirmada, ou null se ela é certa. */
function findAdjustmentDoubt({ issuedAt }: RequirementContext): Doubt | null {
  const id = "CR001.adjustmentBeforeBan";
  if (issuedAt === null) {
    return {
      id,
      text: "a nota não tem data de emissão válida, e a proibição só foi publicada em 04/12/2026 (NT 2025.002 v1.60, regra UB12-05)",
    };
  }
  return isInPeriod("adjustmentBan", issuedAt)
    ? null
    : {
        id,
        text: "a nota é anterior à publicação da proibição, em 04/12/2026 (NT 2025.002 v1.60, regra UB12-05)",
      };
}

/** NT 2026.005 v1.01, item 2.4: nessas notas o grupo espelha o item da nota de fornecimento. */
function mirrorsSupplyInvoice(context: RequirementContext): boolean {
  const { issuePurpose, creditNoteType, debitNoteType } = context;
  return (
    issuePurpose === "4" ||
    creditNoteType === "03" ||
    creditNoteType === "06" ||
    debitNoteType === "09"
  );
}

function findMeiDoubt(context: RequirementContext): Doubt | null {
  const { issuedAt } = context;
  if (mirrorsSupplyInvoice(context)) {
    return {
      id: "CR001.meiMirror",
      text: "em devolução ou retorno por recusa, o grupo deve espelhar o item da nota de fornecimento referenciada (NT 2026.005, item 2.4); confira com a nota de origem",
    };
  }
  if (issuedAt === null) {
    return {
      id: "CR001.meiBeforeGuidance",
      text: "a nota não tem data de emissão válida, e a orientação de não informar o grupo só foi publicada em 30/10/2026 (NT 2026.005 v1.00, item 2.3)",
    };
  }
  if (!isInPeriod("meiGuidance", issuedAt)) {
    return {
      id: "CR001.meiBeforeGuidance",
      text: "a nota é anterior à orientação de não informar o grupo, publicada em 30/10/2026 (NT 2026.005 v1.00, item 2.3)",
    };
  }
  const purposeTags = findUnusableTags(context).filter((tag) =>
    ["finNFe", "tpNFCredito", "tpNFDebito"].includes(tag),
  );
  return purposeTags.length > 0
    ? {
        id: "CR001.meiPurposeUnknown",
        text: `não é possível saber se é devolução ou retorno por recusa, porque há dado ausente ou inválido em: ${purposeTags.join(", ")}`,
      }
    : null;
}

function resolveUndueStatus(context: RequirementContext): UndueStatus {
  const checks: ReadonlyArray<readonly [UndueReason, Doubt | null]> = [
    ...(context.issuePurpose === "3"
      ? [["adjustment", findAdjustmentDoubt(context)] as const]
      : []),
    ...(context.taxRegimeCode === "4" ? [["mei", findMeiDoubt(context)] as const] : []),
  ];
  const certain = checks.filter(([, doubt]) => doubt === null).map(([reason]) => reason);
  if (context.issuedAt !== null && certain.length > 0) {
    // Na nota de ajuste, a regra do ajuste vale para qualquer regime, inclusive o MEI.
    return {
      kind: certain.includes("adjustment") ? "undue" : "mei",
      issuedAt: context.issuedAt,
    };
  }
  const [first] = checks;
  const doubt = first?.[1] ?? null;
  return first === undefined || doubt === null
    ? ALLOWED
    : {
        kind: "uncertain",
        id: doubt.id,
        message:
          first[0] === "mei"
            ? `grupo IBSCBS informado em ${REASON_LABELS.mei}, que em regra não o informa. A presença do grupo não foi conferida: ${doubt.text}.`
            : `grupo IBSCBS informado em ${REASON_LABELS.adjustment}, que em regra não o admite. Não foi apontado como erro: ${doubt.text}.`,
        action:
          first[0] === "mei" && mirrorsSupplyInvoice(context)
            ? NOTICE_ACTIONS.mirrorSupplyInvoice
            : NOTICE_ACTIONS.uncertainBan,
      };
}

function explainAdjustment(issuedAt: IsoDate): string {
  const rule =
    "A NT 2025.002 (regra UB12-05) trata o grupo como indevido nessa nota. É aviso, e não erro, porque não foi localizada lei que o proíba e";
  return !isInPeriod("ntApril2027", issuedAt)
    ? `${rule} a rejeição 1307 ainda não está ativa em produção (NT 2025.002 v1.62).`
    : `${rule} a NT 2025.002 v1.62 se contradiz sobre a rejeição 1307: o cronograma prevê produção em 26/04/2027, mas a regra diz "implementação futura para produção". Confirme no Portal da NF-e se ela já está ativa.`;
}

function explainMei(issuedAt: IsoDate): string {
  const orientation = isInPeriod("meiWaiver", issuedAt)
    ? "A Resolução CGSN nº 140/2018 (art. 106, § 1º, V) dispensa o MEI de destacar IBS e CBS, e a NT 2026.005 (item 2.3) diz que ele não deve informar o grupo."
    : "A NT 2026.005 (item 2.3) diz que o MEI não deve informar o grupo.";
  return `${orientation} As notas técnicas não preveem rejeição, por isso a presença do grupo não foi apontada como erro.`;
}

/**
 * Indica se o conteúdo do IBSCBS e os totais ficam sem conferência, porque o grupo não deveria
 * estar na nota (ajuste ou MEI). Depende só do cabeçalho, e vale para todos os itens.
 */
export function isIbsCbsContentUnchecked(document: ParsedNfeDocumentMeta): boolean {
  const { kind } = resolveUndueStatus(buildContext(document));
  return kind === "undue" || kind === "mei";
}

/**
 * Confere se o item pode levar o IBSCBS que informou. Na NF-e de ajuste, a partir da publicação da
 * proibição, é achado de aviso, porque só a nota técnica a prevê (decisão do mantenedor, 25/12/2026).
 * No MEI, ou sem os dados que a definem, devolve aviso NOT_CHECKED.
 */
export function evaluateUndueIbsCbs(
  itemNumber: number,
  context: RequirementContext,
): { readonly finding: AuditFinding | null; readonly notice: AuditNotice | null } {
  const status = resolveUndueStatus(context);
  const toNotice = (id: NoticeId, message: string, action: string): AuditNotice =>
    createNotice(id, {
      itemNumber,
      group: "IBSCBS",
      message: `Item ${itemNumber}: ${message}`,
      action,
    });
  switch (status.kind) {
    case "allowed":
      return { finding: null, notice: null };
    case "uncertain":
      return { finding: null, notice: toNotice(status.id, status.message, status.action) };
    case "mei":
      return {
        finding: null,
        notice: toNotice(
          isInPeriod("meiWaiver", status.issuedAt) ? "CR001.meiWaiver" : "CR001.meiGuidance",
          `grupo IBSCBS informado em ${REASON_LABELS.mei}. ${explainMei(status.issuedAt)} O conteúdo do grupo não foi conferido.`,
          NOTICE_ACTIONS.meiIbsCbs,
        ),
      };
    case "undue":
      return {
        finding: createFinding("CR001.undueIbsCbs", {
          issuedAt: status.issuedAt,
          itemNumber,
          field: "IBSCBS",
          message: `Item ${itemNumber}: grupo IBSCBS informado em ${REASON_LABELS.adjustment}. ${explainAdjustment(status.issuedAt)} O conteúdo do grupo não foi conferido.`,
          expected: "Grupo <IBSCBS> não informado",
          found: "informado",
          legalBasis: buildUndueIbsCbsLegalBasis(),
          action: FINDING_ACTIONS.undueIbsCbs,
          rejection: sefazRejection(ntRule("UB12-05"), status.issuedAt),
        }),
        notice: null,
      };
  }
}
