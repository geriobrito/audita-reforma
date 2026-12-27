import type { QuestionId } from "../../context/questions.js";
import type { AuditNotice, TaxName } from "../../types.js";
import { createNotice } from "../registry/create.js";
import { NFSE_CITATIONS } from "../registry/nfse-citations.js";
import type { NfseNoticeName } from "../registry/nfse-citations.js";

/** Motivo de um aviso, com o que fazer. O registro e a citação vêm do id. */
export interface NfseNoticeReason {
  readonly id: NfseNoticeName;
  /** Texto sem ponto final: a citação entra logo depois dele. */
  readonly reason: string;
  readonly action: string;
}

interface NfseNoticeDetail extends NfseNoticeReason {
  readonly group: AuditNotice["group"];
  readonly tax?: TaxName;
  /** Frases antes e depois do motivo. */
  readonly before?: string;
  readonly after?: string;
  /** Perguntas de que o aviso dependeu. */
  readonly confirmedBy?: readonly QuestionId[];
}

/** Aviso da NFS-e, com a citação da fonte no fim do motivo. */
export function createNfseNotice(detail: NfseNoticeDetail): AuditNotice {
  const { id, group, tax, before = "", reason, after, action, confirmedBy } = detail;
  const citation = NFSE_CITATIONS[id];
  return createNotice(`NFSE.${id}`, {
    itemNumber: null,
    group,
    ...(tax !== undefined ? { tax } : {}),
    message: `${before}${reason}${citation !== null ? ` (${citation})` : ""}.${after !== undefined ? ` ${after}` : ""}`,
    action,
    ...(confirmedBy !== undefined ? { confirmedBy } : {}),
  });
}
