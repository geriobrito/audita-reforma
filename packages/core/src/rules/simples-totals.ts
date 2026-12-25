import type { IsoDate } from "@audita-reforma/dados";
import { toCalendarDate } from "../calendar-date.js";
import { formatCentsBrl, sumCentsSafe } from "../money.js";
import type { AuditFinding, AuditNotice, ParsedNfe, ParsedNfeDocumentMeta } from "../types.js";
import { FINDING_ACTIONS, NOTICE_ACTIONS } from "./actions.js";
import { compareTotalField } from "./cr006.js";
import { buildCr006LegalBasis } from "./legal-basis.js";
import { createFinding, createNotice } from "./registry/create.js";
import type { NoticeId } from "./registry/create.js";
import { ntRule } from "./registry/nt-rules.js";
import { isInPeriod } from "./registry/periods.js";
import { sefazRejection } from "./registry/rejections.js";
import { describeRejection } from "./tax-slice.js";

const NOTE = "NT 2026.005 v1.01";
/** Só valem desde a produção dos campos do Simples (período simplesFields). */
const VALIDATIONS = {
  missing: ntRule("W59h-10"),
  notAllowed: ntRule("W59h-20"),
} as const;

const FIELD = "IBSCBSTot.gTribSN";

export interface SimplesTotalsEvaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
}

const NOTHING: SimplesTotalsEvaluation = { findings: [], notices: [] };

/**
 * Só nota normal, de crédito ou de débito comum. Devolução e retorno por recusa espelham a nota de
 * origem (NT 2026.005, item 2.4), e a complementar completa outra: nelas, só se comparam valores
 * quando o grupo está no item e no total.
 */
function dependsOnAnotherInvoice(document: ParsedNfeDocumentMeta): boolean {
  const { issuePurpose, creditNoteType, debitNoteType } = document;
  return (
    !["1", "5", "6"].includes(issuePurpose ?? "") ||
    ["03", "06"].includes(creditNoteType ?? "") ||
    debitNoteType === "09"
  );
}

function notChecked(id: NoticeId, reason: string): SimplesTotalsEvaluation {
  return {
    findings: [],
    notices: [
      createNotice(id, {
        itemNumber: null,
        group: "gTribSN",
        message: `Totais da nota: o total do Simples Nacional (gTribSN de IBSCBSTot) não foi conferido, porque ${reason}.`,
        action: NOTICE_ACTIONS.simplesTotals,
      }),
    ],
  };
}

function presenceFinding(
  issuedAt: IsoDate,
  isMissing: boolean,
  problem: string,
  expected: string,
  action: string,
): SimplesTotalsEvaluation {
  const validation = isMissing ? VALIDATIONS.missing : VALIDATIONS.notAllowed;
  return {
    findings: [
      createFinding(isMissing ? "CR006.missingSimplesTotal" : "CR006.undueSimplesTotal", {
        itemNumber: null,
        field: FIELD,
        message: `${problem} ${describeRejection(validation)}`,
        expected,
        found: isMissing ? "ausente" : "informado",
        legalBasis: buildCr006LegalBasis(validation),
        action,
        rejection: sefazRejection(validation, issuedAt),
      }),
    ],
    notices: [],
  };
}

/**
 * CR006 — Confere os totais do Simples Nacional (gTribSN de IBSCBSTot) contra a soma exata dos
 * itens. Os valores dos itens são os declarados: o núcleo não os recalcula.
 */
export function evaluateSimplesTotals(nfe: ParsedNfe): SimplesTotalsEvaluation {
  // Sem IBSCBSTot, a CR006 já aponta a falta de todos os totais (rejeição 1119).
  if (nfe.totals === null) {
    return NOTHING;
  }
  const items = nfe.items.flatMap((item) => item.ibsCbs?.simplesTaxes ?? []);
  const declared = nfe.totals.simplesTaxes ?? null;
  if (items.length === 0 && declared === null) {
    return NOTHING;
  }

  const issuedAt = toCalendarDate(nfe.document.issuedAt);
  if (issuedAt === null) {
    return notChecked(
      "CR006.simplesTotalsBeforeStart",
      `a nota não tem data de emissão válida, e as rejeições desse total só valem desde 14/12/2026 (${NOTE})`,
    );
  }
  if (!isInPeriod("simplesFields", issuedAt)) {
    return notChecked(
      "CR006.simplesTotalsBeforeStart",
      `a nota é anterior a 14/12/2026, início em produção dos campos e das rejeições do Simples (${NOTE})`,
    );
  }
  if ((declared === null || items.length === 0) && dependsOnAnotherInvoice(nfe.document)) {
    return notChecked(
      "CR006.simplesTotalsSourceInvoice",
      "o grupo não aparece ao mesmo tempo nos itens e no total, e, em devolução, retorno por recusa, nota complementar ou nota sem finalidade válida, isso depende da nota de origem",
    );
  }

  const ibsCents = sumCentsSafe(
    items.map(({ ibs }) => ibs?.valueCents ?? 0),
    `${FIELD}.vIBSSN`,
  );
  const cbsCents = sumCentsSafe(
    items.map(({ cbs }) => cbs.valueCents),
    `${FIELD}.vCBSSN`,
  );
  if (declared === null) {
    const amounts = `IBS de ${formatCentsBrl(ibsCents)} e CBS de ${formatCentsBrl(cbsCents)}`;
    return presenceFinding(
      issuedAt,
      true,
      `Total do Simples Nacional (gTribSN) ausente em IBSCBSTot, embora os itens somem ${amounts}.`,
      `Grupo <gTribSN> com ${amounts}`,
      FINDING_ACTIONS.missingSimplesTotal(ibsCents, cbsCents),
    );
  }
  if (items.length === 0) {
    return presenceFinding(
      issuedAt,
      false,
      "Total do Simples Nacional (gTribSN) informado em IBSCBSTot, embora nenhum item tenha o grupo gTribSN.",
      "Grupo <gTribSN> não informado",
      FINDING_ACTIONS.undueSimplesTotal,
    );
  }
  return {
    findings: [
      compareTotalField(
        issuedAt,
        `${FIELD}.vIBSSN`,
        "do IBS no Simples Nacional (vIBSSN)",
        declared.ibsCents,
        ibsCents,
        "W59i-10",
      ),
      compareTotalField(
        issuedAt,
        `${FIELD}.vCBSSN`,
        "da CBS no Simples Nacional (vCBSSN)",
        declared.cbsCents,
        cbsCents,
        "W59j-10",
      ),
    ].filter((finding) => finding !== null),
    notices: [],
  };
}
