import type { AuditFinding, AuditNotice, RuleCode } from "../../types.js";
import type { NfeFindingId } from "./nfe-findings.js";
import type { NfeNoticeId } from "./nfe-notices.js";
import type { NfseFindingId } from "./nfse-findings.js";
import type { NfseNoticeId } from "./nfse-notices.js";

/**
 * Únicos construtores de achados e avisos: exigem o id de uma entrada do registro. O registro entra
 * só como tipo, para não pesar no pacote do site.
 */

export type FindingId = NfeFindingId | NfseFindingId;
export type NoticeId = NfeNoticeId | NfseNoticeId;
export type RuleEntryId = FindingId | NoticeId;

/** Entrada que gerou cada ocorrência. Interno: o id não sai no relatório. */
const entryIds = new WeakMap<AuditFinding | AuditNotice, RuleEntryId>();

/** Achados que são aviso, e não erro. O teste severity.test.ts confere a lista com o registro. */
const WARNING_FINDINGS: ReadonlySet<FindingId> = new Set<FindingId>([
  "CR001.undueIbsCbs",
  "CR002.expired",
  "CR003.expired",
  "CR006.IBSCBSTot.vBCIBSCBS",
  "CR006.IBSCBSTot.gIBS.vCredPresCondSus",
  "CR006.IBSCBSTot.gCBS.vCredPresCondSus",
  "CR102.expired",
  "CR103.expired",
  "CR106.vTotNF",
  "CR109.healthNbs",
  "CR109.sportsEducationNbs",
]);

export function createFinding(
  id: FindingId,
  detail: Omit<AuditFinding, "ruleCode" | "severity">,
): AuditFinding {
  const finding: AuditFinding = {
    ruleCode: id.slice(0, id.indexOf(".")) as RuleCode,
    severity: WARNING_FINDINGS.has(id) ? "warning" : "error",
    ...detail,
  };
  entryIds.set(finding, id);
  return finding;
}

export function createNotice(id: NoticeId, detail: Omit<AuditNotice, "code">): AuditNotice {
  const notice: AuditNotice = { code: "NOT_CHECKED", ...detail };
  entryIds.set(notice, id);
  return notice;
}

export function getRuleEntryId(occurrence: AuditFinding | AuditNotice): RuleEntryId | undefined {
  return entryIds.get(occurrence);
}
