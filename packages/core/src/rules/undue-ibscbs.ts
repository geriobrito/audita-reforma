import type { IsoDate } from "@audita-reforma/dados";
import type { AuditFinding, AuditNotice, ParsedNfeDocumentMeta } from "../types.js";
import { FINDING_ACTIONS, NOTICE_ACTIONS } from "./actions.js";
import { buildUndueIbsCbsLegalBasis } from "./legal-basis.js";
import { buildContext, findUnusableTags } from "./requirement-context.js";
import type { RequirementContext } from "./requirement-context.js";

/** Publicação da NT 2025.002 v1.60, que criou a regra UB12-05 (NF-e de ajuste). */
const ADJUSTMENT_BAN_DATE = "2026-12-04";
/** Publicação da NT 2026.005 v1.00, item 2.3 (MEI). */
const MEI_BAN_DATE = "2026-10-30";
/**
 * Produção da rejeição 1307 no cronograma da NT 2025.002 v1.61. A própria regra UB12-05 diz
 * "implementação futura para produção", sem data.
 */
const REJECTION_1307_SCHEDULED_DATE = "2027-04-26";

type UndueReason = "adjustment" | "mei";

/** Situação do grupo IBSCBS informado: admitido, de proibição incerta ou indevido. */
type UndueStatus =
  | { readonly kind: "allowed" }
  | { readonly kind: "uncertain"; readonly message: string; readonly action: string }
  | {
      readonly kind: "undue";
      readonly issuedAt: IsoDate;
      readonly reasons: readonly UndueReason[];
    };

const ALLOWED: UndueStatus = { kind: "allowed" };
const REASON_LABELS: Record<UndueReason, string> = {
  adjustment: "NF-e de ajuste (finNFe=3)",
  mei: "NF-e de MEI (CRT=4)",
};

/** Motivo pelo qual a proibição não pode ser afirmada, ou null se ela é certa. */
function findAdjustmentDoubt({ issuedAt }: RequirementContext): string | null {
  if (issuedAt === null) {
    return "a nota não tem data de emissão válida, e a proibição só foi publicada em 04/12/2026 (NT 2025.002 v1.60, regra UB12-05)";
  }
  return issuedAt < ADJUSTMENT_BAN_DATE
    ? "a nota é anterior à publicação da proibição, em 04/12/2026 (NT 2025.002 v1.60, regra UB12-05)"
    : null;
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

function findMeiDoubt(context: RequirementContext): string | null {
  const { issuedAt } = context;
  if (mirrorsSupplyInvoice(context)) {
    return "em devolução ou retorno por recusa, o grupo deve espelhar o item da nota de fornecimento referenciada (NT 2026.005, item 2.4); confira com a nota de origem";
  }
  if (issuedAt === null) {
    return "a nota não tem data de emissão válida, e a proibição só foi publicada em 30/10/2026 (NT 2026.005 v1.00, item 2.3)";
  }
  if (issuedAt < MEI_BAN_DATE) {
    return "a nota é anterior à publicação da proibição, em 30/10/2026 (NT 2026.005 v1.00, item 2.3)";
  }
  const purposeTags = findUnusableTags(context).filter((tag) =>
    ["finNFe", "tpNFCredito", "tpNFDebito"].includes(tag),
  );
  return purposeTags.length > 0
    ? `não é possível saber se é devolução ou retorno por recusa, porque há dado ausente ou inválido em: ${purposeTags.join(", ")}`
    : null;
}

function resolveUndueStatus(context: RequirementContext): UndueStatus {
  const checks: ReadonlyArray<readonly [UndueReason, string | null]> = [
    ...(context.issuePurpose === "3"
      ? [["adjustment", findAdjustmentDoubt(context)] as const]
      : []),
    ...(context.taxRegimeCode === "4" ? [["mei", findMeiDoubt(context)] as const] : []),
  ];
  // Basta uma proibição certa para o grupo ser indevido.
  const reasons = checks.filter(([, doubt]) => doubt === null).map(([reason]) => reason);
  if (reasons.length > 0 && context.issuedAt !== null) {
    return { kind: "undue", issuedAt: context.issuedAt, reasons };
  }
  const [first] = checks;
  return first === undefined
    ? ALLOWED
    : {
        kind: "uncertain",
        message: `grupo IBSCBS informado em ${REASON_LABELS[first[0]]}, que em regra não o admite. Não foi apontado como erro: ${first[1] ?? ""}.`,
        action:
          first[0] === "mei" && mirrorsSupplyInvoice(context)
            ? NOTICE_ACTIONS.mirrorSupplyInvoice
            : NOTICE_ACTIONS.uncertainBan,
      };
}

function explainReason(reason: UndueReason, issuedAt: IsoDate): string {
  if (reason === "mei") {
    return "A NT 2026.005 (item 2.3) diz que o MEI não deve informar o grupo; as NT 2025.002 v1.61 e 2026.005 v1.01 não preveem rejeição específica para esse caso.";
  }
  const rule = "A NT 2025.002 (regra UB12-05) trata o grupo como indevido na NF-e de ajuste.";
  return issuedAt < REJECTION_1307_SCHEDULED_DATE
    ? `${rule} A rejeição 1307 ainda não está ativa em produção (NT 2025.002 v1.61), por isso a presença do grupo, sozinha, não impede a autorização da nota.`
    : `${rule} A NT 2025.002 v1.61 se contradiz sobre a rejeição 1307: o cronograma prevê produção em 26/04/2027, mas a regra diz "implementação futura para produção". Confirme no Portal da NF-e se ela já está ativa.`;
}

/** Indica se todo IBSCBS da nota é indevido. Depende só do cabeçalho, e vale para todos os itens. */
export function isIbsCbsUndue(document: ParsedNfeDocumentMeta): boolean {
  return resolveUndueStatus(buildContext(document)).kind === "undue";
}

/**
 * Confere se o item pode levar o IBSCBS que informou. É erro só a partir da publicação de cada
 * proibição; antes dela, ou sem os dados que a definem, devolve aviso NOT_CHECKED.
 */
export function evaluateUndueIbsCbs(
  itemNumber: number,
  context: RequirementContext,
): { readonly finding: AuditFinding | null; readonly notice: AuditNotice | null } {
  const status = resolveUndueStatus(context);
  switch (status.kind) {
    case "allowed":
      return { finding: null, notice: null };
    case "uncertain":
      return {
        finding: null,
        notice: {
          code: "NOT_CHECKED",
          itemNumber,
          group: "IBSCBS",
          message: `Item ${itemNumber}: ${status.message}`,
          action: status.action,
        },
      };
    case "undue": {
      const { issuedAt, reasons } = status;
      const labels = reasons.map((reason) => REASON_LABELS[reason]).join(" e ");
      const explanations = reasons.map((reason) => explainReason(reason, issuedAt)).join(" ");
      return {
        finding: {
          ruleCode: "CR001",
          severity: "error",
          itemNumber,
          field: "IBSCBS",
          message: `Item ${itemNumber}: grupo IBSCBS informado indevidamente em ${labels}. Contraria a legislação. ${explanations} O conteúdo do grupo não foi conferido.`,
          expected: "Grupo <IBSCBS> não informado",
          found: "informado",
          legalBasis: buildUndueIbsCbsLegalBasis({
            isAdjustment: reasons.includes("adjustment"),
            isMei: reasons.includes("mei"),
          }),
          action: FINDING_ACTIONS.undueIbsCbs,
        },
        notice: null,
      };
    }
  }
}
