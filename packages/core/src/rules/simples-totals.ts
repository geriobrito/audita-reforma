import { toCalendarDate } from "../calendar-date.js";
import { formatCentsBrl, sumCentsSafe } from "../money.js";
import type { AuditFinding, AuditNotice, ParsedNfe, ParsedNfeDocumentMeta } from "../types.js";
import { FINDING_ACTIONS, NOTICE_ACTIONS } from "./actions.js";
import { compareTotalField } from "./cr006.js";
import { buildCr006LegalBasis } from "./legal-basis.js";
import { describeRejection } from "./tax-slice.js";
import type { NtValidation } from "./tax-slice.js";

/**
 * Produção dos campos do Simples Nacional na NF-e: NT 2026.005 v1.01, "Histórico de Alterações /
 * Cronograma" (a v1.00 previa 16/11/2026). As rejeições 1275, 1276, 1277 e 1284 conferem esses
 * campos e não valem antes deles. Aqui conta a emissão, e não o fato gerador: a rejeição atua na
 * autorização, que não é anterior à emissão.
 */
export const SIMPLES_FIELDS_PRODUCTION_DATE = "2026-12-14";

const NOTE = "NT 2026.005 v1.01";
const VALIDATIONS = {
  missing: { rejection: "1275", rule: "W59h-10", note: NOTE },
  notAllowed: { rejection: "1276", rule: "W59h-20", note: NOTE },
  ibs: { rejection: "1277", rule: "W59i-10", note: NOTE },
  cbs: { rejection: "1284", rule: "W59j-10", note: NOTE },
} as const satisfies Record<string, NtValidation>;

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

function notChecked(reason: string): SimplesTotalsEvaluation {
  return {
    findings: [],
    notices: [
      {
        code: "NOT_CHECKED",
        itemNumber: null,
        group: "gTribSN",
        message: `Totais da nota: o total do Simples Nacional (gTribSN de IBSCBSTot) não foi conferido, porque ${reason}.`,
        action: NOTICE_ACTIONS.simplesTotals,
      },
    ],
  };
}

function presenceFinding(
  isMissing: boolean,
  problem: string,
  expected: string,
  action: string,
): SimplesTotalsEvaluation {
  const validation = isMissing ? VALIDATIONS.missing : VALIDATIONS.notAllowed;
  return {
    findings: [
      {
        ruleCode: "CR006",
        severity: "error",
        itemNumber: null,
        field: FIELD,
        message: `${problem} ${describeRejection(validation)}`,
        expected,
        found: isMissing ? "ausente" : "informado",
        legalBasis: buildCr006LegalBasis(validation),
        action,
      },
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
      `a nota não tem data de emissão válida, e as rejeições desse total só valem desde 14/12/2026 (${NOTE})`,
    );
  }
  if (issuedAt < SIMPLES_FIELDS_PRODUCTION_DATE) {
    return notChecked(
      `a nota é anterior a 14/12/2026, início em produção dos campos e das rejeições do Simples (${NOTE})`,
    );
  }
  if ((declared === null || items.length === 0) && dependsOnAnotherInvoice(nfe.document)) {
    return notChecked(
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
      true,
      `Total do Simples Nacional (gTribSN) ausente em IBSCBSTot, embora os itens somem ${amounts}.`,
      `Grupo <gTribSN> com ${amounts}`,
      FINDING_ACTIONS.missingSimplesTotal(ibsCents, cbsCents),
    );
  }
  if (items.length === 0) {
    return presenceFinding(
      false,
      "Total do Simples Nacional (gTribSN) informado em IBSCBSTot, embora nenhum item tenha o grupo gTribSN.",
      "Grupo <gTribSN> não informado",
      FINDING_ACTIONS.undueSimplesTotal,
    );
  }
  return {
    findings: [
      compareTotalField(
        `${FIELD}.vIBSSN`,
        "do IBS no Simples Nacional (vIBSSN)",
        declared.ibsCents,
        ibsCents,
        VALIDATIONS.ibs,
      ),
      compareTotalField(
        `${FIELD}.vCBSSN`,
        "da CBS no Simples Nacional (vCBSSN)",
        declared.cbsCents,
        cbsCents,
        VALIDATIONS.cbs,
      ),
    ].filter((finding) => finding !== null),
    notices: [],
  };
}
