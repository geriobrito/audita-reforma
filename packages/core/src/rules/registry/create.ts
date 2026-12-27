import type { IsoDate } from "@audita-reforma/dados";
import { formatIsoDateBr } from "../../calendar-date.js";
import type { AuditFinding, AuditNotice, RuleCode } from "../../types.js";
import type { NfeFindingId } from "./nfe-findings.js";
import type { NfeNoticeId } from "./nfe-notices.js";
import type { NfseFindingId } from "./nfse-findings.js";
import type { NfseNoticeId } from "./nfse-notices.js";
import { PERIODS, isInPeriod } from "./periods.js";

/**
 * Únicos construtores de achados e avisos: exigem o id de uma entrada do registro. O registro entra
 * só como tipo, para não pesar no pacote do site.
 */

export type FindingId = NfeFindingId | NfseFindingId;
export type NoticeId = NfeNoticeId | NfseNoticeId;
export type RuleEntryId = FindingId | NoticeId;

/** Entrada que gerou cada ocorrência. Interno: o id não sai no relatório. */
const entryIds = new WeakMap<AuditFinding | AuditNotice, RuleEntryId>();

/** Achados que são aviso, e não erro, em qualquer data. O teste severity.test.ts confere a lista com o registro. */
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

/** NOT_CHECKED que é aviso: algo na nota não combina. Os outros só dizem o que não foi conferido. */
const WARNING_NOTICES: ReadonlySet<NoticeId> = new Set<NoticeId>([
  "CR001.lossDebitNote",
  "CR001.meiGuidance",
  "CR001.meiWaiver",
  "CR001.unexpectedSimplesGroup",
  "CR001.simplesIbsMissing",
  "CR001.simplesIbsUnexpected",
  "CR001.unexpectedRegularGroup",
  "CR001.unexpectedActivityCode",
  "CR001.missingActivityCode",
  "CR001.incompatibleSimplesCode",
  "CR001.inconsistentRegime",
  "NFE.regimeConflict",
  "CR007.govReductionMismatch",
  "CR007.excessCbs",
  "CR007.accepted2027Rate",
  "CR007.govPurchaseRate",
  "CR007.zfmCbsRate",
  "CR007.regularTaxationRate",
  "CR007.nonStandardRate",
  "CR007.testEnvironmentCbs2027",
  "CR007.rate2025",
  "CR007.transitionIbsRate",
  "NFSE.specificRegimeRate",
  "NFSE.untaxedValue",
  "NFSE.negativeBase",
  "NFSE.regimeConflict",
  "NFSE.pisCofinsConflict",
]);

/** Regras da NT 2025.002 que entraram em produção depois de 01/01/2026, quando a condição vira erro. */
const ERROR_SINCE_FEBRUARY: ReadonlySet<FindingId> = new Set<NfeFindingId>([
  "CR001.missing.gAjusteCompet",
  "CR001.missing.gCredPresIBSZFM",
  "CR001.missing.gEstornoCred",
  "CR001.undue.gAjusteCompet",
  "CR001.undue.gCredPresIBSZFM",
  "CR001.undue.gEstornoCred",
  "CR006.IBSCBSTot.gEstornoCred.vIBSEstCred",
  "CR006.IBSCBSTot.gEstornoCred.vCBSEstCred",
]);

/**
 * Por que o achado da NF-e, que seria erro, é só aviso na data da nota; null quando é erro (decisão G4).
 * O teste severity.test.ts confere a lista de fevereiro com o registro.
 */
function explainEarlyWarning(id: NfeFindingId, issuedAt: IsoDate | null): string | null {
  const start = ERROR_SINCE_FEBRUARY.has(id) ? "ntFebruary2026" : "lawEffective";
  if (isInPeriod(start, issuedAt)) {
    return null;
  }
  const since = formatIsoDateBr(PERIODS[start].start);
  if (issuedAt === null) {
    return `a nota não tem data de emissão válida, e este ponto só é erro em nota emitida a partir de ${since}`;
  }
  return isInPeriod("lawEffective", issuedAt)
    ? `a regra da NT 2025.002 que confere este ponto só entrou em produção em ${since}, depois da emissão da nota`
    : `a nota é anterior a ${formatIsoDateBr(PERIODS.lawEffective.start)}: segundo a NT 2025.002, o preenchimento do IBS e da CBS era facultativo e sem valor jurídico para os novos tributos`;
}

type FindingDetail = Omit<AuditFinding, "ruleCode" | "severity">;
/** Na NF-e, a gravidade depende da data de emissão, já validada; null é nota sem data válida. */
type NfeFindingDetail = FindingDetail & { readonly issuedAt: IsoDate | null };

const isNfeFinding = (id: FindingId): id is NfeFindingId => !id.startsWith("CR1");

export function createFinding(id: NfeFindingId, detail: NfeFindingDetail): AuditFinding;
export function createFinding(id: NfseFindingId, detail: FindingDetail): AuditFinding;
export function createFinding(
  id: FindingId,
  { issuedAt = null, ...detail }: FindingDetail & Partial<NfeFindingDetail>,
): AuditFinding {
  const isWarning = WARNING_FINDINGS.has(id);
  const reason = !isWarning && isNfeFinding(id) ? explainEarlyWarning(id, issuedAt) : null;
  const finding: AuditFinding = {
    ruleCode: id.slice(0, id.indexOf(".")) as RuleCode,
    severity: isWarning || reason !== null ? "warning" : "error",
    ...detail,
    ...(reason !== null
      ? { message: `${detail.message} É aviso, e não erro, porque ${reason}.` }
      : {}),
  };
  entryIds.set(finding, id);
  return finding;
}

export function createNotice(
  id: NoticeId,
  detail: Omit<AuditNotice, "code" | "kind">,
): AuditNotice {
  const notice: AuditNotice = {
    code: "NOT_CHECKED",
    ...detail,
    ...(WARNING_NOTICES.has(id) ? { kind: "warning" } : {}),
  };
  entryIds.set(notice, id);
  return notice;
}

/** Cópia da ocorrência com o que dependeu de confirmação, sem perder a entrada do registro. */
export function withConfirmation<Occurrence extends AuditFinding | AuditNotice>(
  occurrence: Occurrence,
  detail: Partial<Pick<AuditFinding, "message" | "confirmedBy">>,
): Occurrence {
  const copy = { ...occurrence, ...detail };
  const id = entryIds.get(occurrence);
  if (id !== undefined) {
    entryIds.set(copy, id);
  }
  return copy;
}

export function getRuleEntryId(occurrence: AuditFinding | AuditNotice): RuleEntryId | undefined {
  return entryIds.get(occurrence);
}
