import { findClassTrib, findCst } from "@audita-reforma/dados";
import type { ClassTribEntry, CstEntry, IsoDate } from "@audita-reforma/dados";
import type {
  AuditFinding,
  AuditNotice,
  ParsedIbsCbsGroup,
  ParsedNfeDocumentMeta,
  ParsedNfeItem,
} from "../types.js";
import type { AnswerUse } from "../context/effects.js";
import { completeTaxRegime } from "../context/issuer-regime.js";
import { getAnswerLabel } from "../context/questions.js";
import type { NoteAnswers } from "../context/questions.js";
import { FINDING_ACTIONS, NOTICE_ACTIONS } from "./actions.js";
import type { CodeName } from "./actions.js";
import { GOV_PURCHASE_VALIDATIONS, GROUP_RULES } from "./group-rules.js";
import type { GroupRule } from "./group-rules.js";
import { buildCr001LegalBasis } from "./legal-basis.js";
import type { RuleTableReference } from "./legal-basis.js";
import { POSTPONED_OBLIGATION_REASON, isInPostponedPeriod } from "./postponement.js";
import { createFinding, createNotice } from "./registry/create.js";
import type { NoticeId } from "./registry/create.js";
import type { NfeFindingId } from "./registry/nfe-findings.js";
import { ntRule } from "./registry/nt-rules.js";
import type { NtValidation } from "./registry/nt-rules.js";
import { isInPeriod } from "./registry/periods.js";
import { sefazRejection } from "./registry/rejections.js";
import { buildContext, findUnusableTags } from "./requirement-context.js";
import type { RequirementContext } from "./requirement-context.js";
import { describeDateConflict, evaluateSimplesItem } from "./simples.js";
import { getSimplesModality } from "./simples-regime.js";
import type { SimplesModality } from "./simples-regime.js";
import { evaluateUndueIbsCbs, isIbsCbsContentUnchecked } from "./undue-ibscbs.js";

export interface Cr001Evaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
  /** Confirmações do usuário usadas no item. */
  readonly uses?: readonly AnswerUse[];
}

/** Primeiro dígito do CFOP no esquema oficial (PL_010i v1.03, leiauteNFe_v4.00.xsd). */
const CFOP_CODES = /^[123567]\d{3}$/;

/** Falta do IBSCBS. */
const MISSING_IBSCBS_VALIDATION = ntRule("UB12-10");

type NoticeGroup = "IBSCBS" | GroupRule["group"];

/**
 * Exigibilidade do grupo: `waived` só com dispensa certa; `uncertain` vira aviso NOT_CHECKED;
 * `required` vira erro.
 */
type Requirement =
  | { readonly kind: "waived" }
  | {
      readonly kind: "uncertain";
      readonly id: NoticeId;
      readonly reason: string;
      readonly action: string;
    }
  | { readonly kind: "required"; readonly issuedAt: IsoDate };

/** Tributos que o optante sem regime regular informa em gTribSN. */
const MISSING_SIMPLES_TAXES: Partial<Record<SimplesModality, string>> = {
  pure: "IBS e CBS",
  excess: "CBS",
};

/** CRT do Simples Nacional, com ou sem regime regular de IBS e CBS. */
function isSimplesIssuer({ taxRegimeCode }: RequirementContext): boolean {
  return taxRegimeCode === "1" || taxRegimeCode === "2";
}

/**
 * Optante com regime regular em janeiro e fevereiro de 2027. O adiamento para 01/03/2027 só cita quem
 * não optou por esse regime (Ato Conjunto nº 4/2026, art. 1º, § 1º, na redação do nº 27/2026). O
 * Comunicado Conjunto de 23/12/2026 indica o destaque para quem optou, mas orienta e não cria
 * obrigação, e nenhum ato diz como o acordo do STF se aplica: a falta do grupo é aviso. Antes de 2027
 * a opção não produz efeito, e a nota segue como a dos demais optantes.
 */
function isHybridInPostponement({ document, issuedAt }: RequirementContext): boolean {
  return (
    issuedAt !== null && isInPostponedPeriod(issuedAt) && getSimplesModality(document) === "hybrid"
  );
}

const WAIVED: Requirement = { kind: "waived" };
const NOTHING: Cr001Evaluation = { findings: [], notices: [] };

function uncertain(id: NoticeId, reason: string, action: string): Requirement {
  return { kind: "uncertain", id, reason, action };
}

function uncertainByTags(tags: readonly string[]): Requirement {
  return uncertain(
    "CR001.unusableTags",
    `não é possível saber se o grupo é exigido, porque há dado ausente ou inválido em: ${tags.join(", ")}`,
    NOTICE_ACTIONS.unusableTags(tags),
  );
}

/** Exigibilidade do grupo IBSCBS. A primeira condição atendida decide. */
function resolveIbsCbsRequirement(
  item: ParsedNfeItem,
  context: RequirementContext,
  isRegimeConfirmed = false,
): Requirement {
  const { issuedAt, issuePurpose, taxRegimeCode, creditNoteType, debitNoteType } = context;

  // NT 2025.002 v1.62, regra UB12-05: a NF-e de ajuste não pode levar o grupo.
  if (issuePurpose === "3") {
    return WAIVED;
  }
  // NT 2026.005 v1.01: o MEI (CRT=4) não deve informar o grupo.
  if (taxRegimeCode === "4") {
    return WAIVED;
  }
  if (issuedAt !== null) {
    if (!isInPeriod("lawEffective", issuedAt)) {
      return WAIVED;
    }
    if (isSimplesIssuer(context)) {
      if (context.simplesPeriod === "uncertain") {
        return uncertain(
          "CR001.simplesDateConflict",
          describeDateConflict(context.document),
          NOTICE_ACTIONS.simplesDateConflict,
        );
      }
      if (!isInPeriod("simplesObligation", issuedAt) && !isHybridInPostponement(context)) {
        return WAIVED;
      }
    }
  }

  const unusableTags = findUnusableTags(context);
  if (issuedAt === null || unusableTags.length > 0) {
    return uncertainByTags(unusableTags);
  }

  // Decisões E3 e E4: com CPF, os regulamentos adiam a obrigação para 01/01/2027, e depois disso o
  // emitente pode ser nanoempreendedor, dispensado. Vem antes das demais dúvidas, que não a alteram.
  if (context.document.issuer?.taxIdType === "CPF") {
    return isInPeriod("individualObligation", issuedAt)
      ? uncertain(
          "CR001.individualIssuer",
          "o emitente tem CPF e pode ser nanoempreendedor, que é dispensado de emitir documento fiscal se não optou pelo regime regular de IBS e CBS (Ato Conjunto RFB/CGIBS nº 6/2026, arts. 2º e 3º, até 31/12/2028; Decreto nº 13.140/2026, art. 1º). A NF-e não mostra essa condição",
          NOTICE_ACTIONS.individualIssuer,
        )
      : uncertain(
          "CR001.individualBeforeStart",
          "o emitente tem CPF, e a obrigação da pessoa física de emitir documento fiscal com IBS e CBS só começa em 01/01/2027 (Decreto nº 12.955/2026, art. 115, § 3º, incluído pelo Decreto nº 13.075/2026, para a CBS; Resolução CGIBS nº 6/2026, art. 617, IV, na redação da Resolução CGIBS nº 13/2026, para o IBS)",
          NOTICE_ACTIONS.individualBeforeStart,
        );
  }

  // Ato Conjunto nº 4/2026 (obrigatória desde 03/08/2026) x cronograma da NT 2025.002
  // ("permanece obrigatório conforme a legislação vigente" desde janeiro de 2026).
  if (!isInPeriod("nfeObligation", issuedAt)) {
    return uncertain(
      "CR001.divergentObligationStart",
      "entre 01/01/2026 e 02/08/2026 as fontes oficiais divergem sobre a obrigação: o Ato Conjunto RFB/CGIBS nº 4/2026 a inicia em 03/08/2026, e a NT 2025.002 a considera vigente desde janeiro",
      NOTICE_ACTIONS.divergentSources,
    );
  }
  // NT 2025.002 v1.62, regra UB12-10, exceção 1.
  if (issuePurpose === "2" || issuePurpose === "4") {
    return uncertain(
      "CR001.referencedInvoice",
      "em nota complementar ou de devolução, a exigência depende da data de emissão da NF-e referenciada (NT 2025.002, regra UB12-10, exceção 1)",
      NOTICE_ACTIONS.referencedIssueDate,
    );
  }
  // NT 2026.005 v1.01: retorno por recusa espelha o item da nota de fornecimento.
  if (creditNoteType === "03" || creditNoteType === "06" || debitNoteType === "09") {
    return uncertain(
      "CR001.refusalReturn",
      "em retorno por recusa, o grupo deve espelhar o item da NF-e de fornecimento referenciada (NT 2026.005)",
      NOTICE_ACTIONS.mirrorSupplyInvoice,
    );
  }
  // NT 2025.002 v1.62, regra UB12-10, exceção 2; Ato Conjunto nº 4/2026, art. 1º, § 2º.
  // A Tabela de Combustíveis Sujeitos à Tributação Monofásica não está em packages/dados.
  if ((item.anpProductCode ?? null) !== null) {
    return uncertain(
      "CR001.fuelProduct",
      "o item tem código da ANP (cProdANP), e a exigência depende de o combustível estar na tabela oficial de tributação monofásica, que esta versão não consulta",
      NOTICE_ACTIONS.fuelTable,
    );
  }
  // CFOP 3xxx são entradas do exterior; o grupo inclui casos que não são importação.
  const isImportPostponed = isInPostponedPeriod(issuedAt);
  if (!isInPeriod("importObligation", issuedAt) || isImportPostponed) {
    const cfop = item.cfop ?? null;
    if (cfop === null || !CFOP_CODES.test(cfop)) {
      return uncertain(
        isImportPostponed ? "CR001.postponedInvalidCfop" : "CR001.invalidCfop",
        isImportPostponed
          ? `sem um CFOP válido, não é possível saber se é importação, cuja obrigação, prevista para 01/01/2027, ${POSTPONED_OBLIGATION_REASON}`
          : "sem um CFOP válido, não é possível saber se é importação, cuja obrigação só começa em 01/01/2027",
        NOTICE_ACTIONS.invalidCfop(isImportPostponed),
      );
    }
    if (cfop.startsWith("3")) {
      return uncertain(
        isImportPostponed ? "CR001.postponedForeignCfop" : "CR001.foreignCfop",
        isImportPostponed
          ? `o CFOP ${cfop} indica entrada do exterior, e a obrigação na importação de bens materiais, prevista para 01/01/2027 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 3º), ${POSTPONED_OBLIGATION_REASON}`
          : `o CFOP ${cfop} indica entrada do exterior, e na importação de bens materiais a obrigação só começa em 01/01/2027 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 3º)`,
        NOTICE_ACTIONS.foreignCfop(isImportPostponed),
      );
    }
  }

  if (isHybridInPostponement(context)) {
    return uncertain(
      "CR001.hybridPostponed",
      `${isRegimeConfirmed ? `você confirmou "${getAnswerLabel("issuerRegime", "simplesRegularOption")}"` : "a nota declara Simples Nacional com regime regular de IBS e CBS (tpRegimeIBSCBS 1)"}, e o adiamento para 01/03/2027 só cita quem não optou por esse regime (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 1º, na redação do Ato Conjunto RFB/CGIBS nº 27/2026). O Comunicado Conjunto RFB/CGIBS de 23/12/2026 dispensa do destaque até 28/02/2027 só as empresas do Simples sem esse regime, o que indica que esta nota já deveria trazer o grupo. O comunicado orienta, mas não cria obrigação, e nenhum ato esclarece como o acordo do STF (ADIs 8.053 e 8.071), que ainda depende de referendo do plenário, se aplica a ela`,
      NOTICE_ACTIONS.hybridPostponed,
    );
  }

  // CRT=3 com opção pendente pelo Simples (tpRegimeIBSCBS 2, 3 ou 4) segue aqui como os demais:
  // a NT 2026.005 v1.01, item 2.1, o trata como regime regular "para todos os fins".
  return { kind: "required", issuedAt };
}

interface ItemRequirement {
  readonly requirement: Requirement;
  /** Contexto da nota, com o CRT confirmado, se foi ele que decidiu. */
  readonly context: RequirementContext;
  readonly isRegimeConfirmed: boolean;
}

/**
 * Exigibilidade do grupo com o regime confirmado pelo usuário. A resposta só conta quando a exigência
 * depende do CRT, e ele é o único dado que falta.
 */
function resolveWithConfirmedRegime(
  item: ParsedNfeItem,
  context: RequirementContext,
  { issuerRegime }: NoteAnswers,
): ItemRequirement {
  const requirement = resolveIbsCbsRequirement(item, context);
  const unusableTags = findUnusableTags(context);
  const completed =
    issuerRegime !== undefined &&
    requirement.kind === "uncertain" &&
    requirement.id === "CR001.unusableTags" &&
    unusableTags.length === 1 &&
    unusableTags[0] === "CRT"
      ? completeTaxRegime(context.document, issuerRegime)
      : null;
  if (completed === null) {
    return { requirement, context, isRegimeConfirmed: false };
  }
  const confirmed = buildContext(completed);
  return {
    requirement: resolveIbsCbsRequirement(item, confirmed, true),
    context: confirmed,
    isRegimeConfirmed: true,
  };
}

/** NT 2025.002 v1.62: exceção comum às regras UB13-30 (exceção 1) e UB13-40. */
function mirrorsAnotherInvoice(context: RequirementContext): boolean {
  const { issuePurpose, creditNoteType, debitNoteType } = context;
  return (
    issuePurpose === "4" ||
    creditNoteType === "03" ||
    creditNoteType === "06" ||
    debitNoteType === "07" ||
    debitNoteType === "09"
  );
}

/** Exigibilidade do subgrupo gIBSCBS quando o CST exige tributação (regra UB13-30). */
function resolveGIbsCbsRequirement(
  context: RequirementContext,
  hasSimplesGroup: boolean,
): Requirement {
  const { issuedAt } = context;
  const isSimplesWithoutRegime = context.taxRegimeCode === "1" && context.ibsCbsRegimeType === null;

  // NT 2026.005 v1.01: o Simples sem tpRegimeIBSCBS informa gTribSN no lugar de gIBSCBS.
  if (isSimplesWithoutRegime && hasSimplesGroup) {
    return WAIVED;
  }
  // Desde 01/03/2027, a falta de gTribSN é conferida à parte (evaluateSimplesItem), e gIBSCBS não
  // cabe na nota do Simples puro. Com datas em conflito, a nota recebe um aviso próprio.
  if (
    isSimplesWithoutRegime &&
    (context.simplesPeriod === "inForce" || context.simplesPeriod === "uncertain")
  ) {
    return WAIVED;
  }
  if (mirrorsAnotherInvoice(context)) {
    return uncertain(
      "CR001.mirroredGroup",
      "a rejeição 1022 não se aplica a devolução, retorno por recusa ou perda em estoque (NT 2025.002, regra UB13-30, exceção 1); confira o item com a nota de origem",
      NOTICE_ACTIONS.mirrorSourceInvoice,
    );
  }
  // NT 2025.002 v1.62, regra UB13-30, exceção 2.
  if (isSimplesWithoutRegime) {
    return uncertain(
      "CR001.simplesWithoutRegime",
      "a rejeição 1022 não se aplica ao Simples Nacional (CRT=1) sem tpRegimeIBSCBS (NT 2025.002, regra UB13-30, exceção 2); confira se o grupo do Simples (gTribSN) é devido",
      NOTICE_ACTIONS.simplesRegime,
    );
  }

  const unusableTags = findUnusableTags(context);
  if (issuedAt === null || unusableTags.length > 0) {
    return uncertainByTags(unusableTags);
  }
  if (!isInPeriod("lawEffective", issuedAt)) {
    return uncertain(
      "CR001.optionalIn2025",
      "em 2025 o preenchimento dos campos de IBS/CBS era facultativo (NT 2025.002)",
      NOTICE_ACTIONS.optionalIn2025,
    );
  }

  return { kind: "required", issuedAt };
}

/** Exigibilidade de gIBSCBSMono quando o CST exige tributação monofásica (regra UB13-40). */
function resolveMonophasicRequirement(context: RequirementContext): Requirement {
  const { issuedAt } = context;

  if (mirrorsAnotherInvoice(context)) {
    return uncertain(
      "CR001.mirroredMonophasic",
      "a rejeição 1116 não se aplica a devolução, retorno por recusa ou perda em estoque (NT 2025.002, regra UB13-40, exceção); confira o item com a nota de origem",
      NOTICE_ACTIONS.mirrorSourceInvoice,
    );
  }
  const unusableTags = findUnusableTags(context);
  if (issuedAt === null || unusableTags.length > 0) {
    return uncertainByTags(unusableTags);
  }
  if (!isInPeriod("monophasicObligation", issuedAt)) {
    return uncertain(
      "CR001.monophasicBeforeStart",
      "a obrigação de informar a tributação monofásica de combustíveis só começa em 01/01/2027 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 2º)",
      NOTICE_ACTIONS.monophasicStart(false),
    );
  }
  if (isSimplesIssuer(context) && context.simplesPeriod === "uncertain") {
    return uncertain(
      "CR001.simplesDateConflict",
      describeDateConflict(context.document),
      NOTICE_ACTIONS.simplesDateConflict,
    );
  }
  if (
    isSimplesIssuer(context) &&
    !isInPeriod("simplesObligation", issuedAt) &&
    !isHybridInPostponement(context)
  ) {
    return uncertain(
      "CR001.monophasicBeforeSimples",
      "para o optante pelo Simples Nacional sem regime regular de IBS e CBS, a obrigação só começa em 01/03/2027 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 1º)",
      NOTICE_ACTIONS.monophasicStart(false),
    );
  }
  if (isInPostponedPeriod(issuedAt)) {
    return uncertain(
      "CR001.monophasicPostponed",
      `a obrigação de informar a tributação monofásica de combustíveis, prevista para 01/01/2027 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 2º), ${POSTPONED_OBLIGATION_REASON}`,
      NOTICE_ACTIONS.monophasicStart(true),
    );
  }
  // O MEI com data e finalidade válidas não chega aqui: o próprio IBSCBS é indevido.
  return { kind: "required", issuedAt };
}

/**
 * Emitente com CNPJ em nota de 2026: pode ser pessoa física inscrita, ainda não obrigada, e o XML não
 * mostra isso (decisão E5).
 */
function mayBeUnobligedIndividual({ document }: RequirementContext, issuedAt: IsoDate): boolean {
  return document.issuer?.taxIdType === "CNPJ" && !isInPeriod("individualObligation", issuedAt);
}

function buildMissingIbsCbsMessage(
  itemNumber: number,
  issuedAt: IsoDate,
  mayBeIndividual: boolean,
): string {
  // O XML não identifica com segurança o emitente que não é contribuinte do ICMS.
  const nonIcmsCaveat = !isInPeriod("nonIcmsObligation", issuedAt)
    ? " Ressalva: se o emitente não é contribuinte do ICMS, a obrigação só começa em 01/12/2026."
    : "";
  const individualCaveat = mayBeIndividual
    ? " Ressalva: a pessoa física inscrita no CNPJ ainda não estava obrigada na data de emissão; a obrigação dela só começa em 01/01/2027."
    : "";
  return `Item ${itemNumber}: grupo IBSCBS ausente no XML da NF-e. Contraria a legislação: o grupo já era obrigatório na data de emissão. A rejeição 1115 ainda não está ativa em produção (NT 2025.002 v1.62), por isso a SEFAZ pode autorizar a nota mesmo assim.${nonIcmsCaveat}${individualCaveat}`;
}

function toNotice(
  itemNumber: number,
  group: NoticeGroup,
  { id, reason, action }: Extract<Requirement, { kind: "uncertain" }>,
): AuditNotice {
  const label = group === "gIBSCBS" ? "subgrupo gIBSCBS" : `grupo ${group}`;
  return createNotice(id, {
    itemNumber,
    group,
    message: `Item ${itemNumber}: ${label} ausente, mas a exigência não foi conferida: ${reason}.`,
    action,
  });
}

function toEvaluation(
  requirement: Requirement,
  itemNumber: number,
  group: NoticeGroup,
  buildFinding: (issuedAt: IsoDate) => AuditFinding,
): Cr001Evaluation {
  switch (requirement.kind) {
    case "waived":
      return NOTHING;
    case "uncertain":
      return { findings: [], notices: [toNotice(itemNumber, group, requirement)] };
    case "required":
      return { findings: [buildFinding(requirement.issuedAt)], notices: [] };
  }
}

/** Entradas oficiais do item. classTrib é null se não existe ou é de outro CST (CR003). */
interface ItemCodes {
  readonly cst: CstEntry;
  readonly classTrib: ClassTribEntry | null;
}

/** Código que decide o grupo, com a tabela que o fundamenta. */
interface GroupDecision {
  readonly isRequired: boolean;
  /** Como o código aparece na mensagem, com o nome dele. */
  readonly code: string;
  readonly source: CodeName;
  readonly codeValue: string;
  readonly reference: RuleTableReference;
}

function findItemCodes(ibsCbs: ParsedIbsCbsGroup): ItemCodes | null {
  const cst = ibsCbs.cst !== null ? findCst(ibsCbs.cst) : undefined;
  if (!cst) {
    return null;
  }
  const classTrib = ibsCbs.cClassTrib !== null ? findClassTrib(ibsCbs.cClassTrib) : undefined;
  return { cst, classTrib: classTrib?.cst === cst.code ? classTrib : null };
}

function decideGroup(rule: GroupRule, codes: ItemCodes): GroupDecision | null {
  if (rule.source === "cst") {
    const { cst } = codes;
    return {
      isRequired: rule.requires(cst),
      code: `o CST ${cst.code} (${cst.description})`,
      source: "CST",
      codeValue: cst.code,
      reference: { officialTable: "cst" },
    };
  }
  const { classTrib } = codes;
  return classTrib === null
    ? null
    : {
        isRequired: rule.requires(classTrib),
        code: `o cClassTrib ${classTrib.code} (${classTrib.name})`,
        source: "cClassTrib",
        codeValue: classTrib.code,
        reference: {
          officialTable: "cClassTrib",
          specificArticle: classTrib.legalBasis.lc214Article,
        },
      };
}

function isGroupPresent(ibsCbs: ParsedIbsCbsGroup, group: GroupRule["group"]): boolean {
  return group === "gIBSCBS" ? ibsCbs.details !== null : ibsCbs.specialGroups.includes(group);
}

function createGroupFinding(
  id: NfeFindingId,
  itemNumber: number,
  context: RequirementContext,
  detail: {
    readonly field: string;
    readonly problem: string;
    /** O que dizer além do problema, quando a rejeição prevista não basta. */
    readonly consequence?: string;
    readonly isMissing: boolean;
    readonly validation: NtValidation;
    readonly action: string;
    readonly reference?: RuleTableReference;
  },
): AuditFinding {
  const tag = `<${detail.field.split(".").at(-1)}>`;
  return createFinding(id, {
    issuedAt: context.issuedAt,
    itemNumber,
    field: detail.field,
    message: `Item ${itemNumber}: ${detail.problem}${detail.consequence !== undefined ? ` ${detail.consequence}` : ""}`,
    expected: detail.isMissing ? `Grupo ${tag} preenchido` : `Grupo ${tag} não informado`,
    found: detail.isMissing ? "ausente" : "informado",
    legalBasis: buildCr001LegalBasis(context.issuedAt ?? undefined, detail.reference),
    action: detail.action,
    rejection: sefazRejection(detail.validation, context.issuedAt),
  });
}

function resolveGroupRequirement(
  rule: GroupRule,
  ibsCbs: ParsedIbsCbsGroup,
  context: RequirementContext,
): Requirement | null {
  switch (rule.group) {
    case "gIBSCBS":
      return resolveGIbsCbsRequirement(context, ibsCbs.specialGroups.includes("gTribSN"));
    case "gIBSCBSMono":
      return resolveMonophasicRequirement(context);
    default:
      // A NT não prevê exceção: basta o indicador da tabela oficial.
      return null;
  }
}

/** Confere um grupo contra o indicador oficial do CST ou do cClassTrib. */
function evaluateGroupRule(
  rule: GroupRule,
  itemNumber: number,
  ibsCbs: ParsedIbsCbsGroup,
  codes: ItemCodes,
  context: RequirementContext,
): Cr001Evaluation {
  const decision = decideGroup(rule, codes);
  const isPresent = isGroupPresent(ibsCbs, rule.group);
  // Subgrupo de gIBSCBS só é exigido quando gIBSCBS existe; a falta deste já é apontada.
  const isParentMissing = rule.parent === "IBSCBS.gIBSCBS" && ibsCbs.details === null;
  if (decision === null || decision.isRequired === isPresent || isParentMissing) {
    return NOTHING;
  }

  const field = `${rule.parent}.${rule.group}`;
  const { code, reference } = decision;
  const actionDetail = {
    group: rule.group,
    purpose: rule.purpose,
    source: decision.source,
    code: decision.codeValue,
  };

  if (isPresent) {
    if (
      rule.group === "gEstornoCred" &&
      context.debitNoteType === "07" &&
      !isInPeriod("lossNoteReversal", context.issuedAt)
    ) {
      return {
        findings: [],
        notices: [
          createNotice("CR001.lossDebitNote", {
            itemNumber,
            group: rule.group,
            message: `Item ${itemNumber}: grupo gEstornoCred informado, embora ${code} não o admita. Não foi apontado como erro porque a rejeição 1172 só passa a valer para nota de débito por perda em estoque em 22/03/2027 (NT 2025.002 v1.60).`,
            action: NOTICE_ACTIONS.lossDebitNote,
          }),
        ],
      };
    }
    return {
      findings: [
        createGroupFinding(`CR001.undue.${rule.group}`, itemNumber, context, {
          field,
          problem: `grupo ${rule.group} (${rule.purpose}) informado, embora ${code} não o admita.`,
          isMissing: false,
          validation: rule.notAllowed,
          action: FINDING_ACTIONS.undueGroup(actionDetail),
          reference,
        }),
      ],
      notices: [],
    };
  }

  const finding = createGroupFinding(`CR001.missing.${rule.group}`, itemNumber, context, {
    field,
    problem: `grupo ${rule.group} (${rule.purpose}) ausente, embora ${code} o exija.`,
    ...(rule.group === "gIBSCBSMono"
      ? {
          consequence:
            "Contraria a legislação: o grupo já era obrigatório na data de emissão. A rejeição 1116 ainda não está ativa em produção (NT 2025.002 v1.62), por isso a SEFAZ pode autorizar a nota mesmo assim.",
        }
      : {}),
    isMissing: true,
    validation: rule.missing,
    action: FINDING_ACTIONS.missingGroup(actionDetail),
    reference,
  });
  const requirement = resolveGroupRequirement(rule, ibsCbs, context);
  return requirement === null
    ? { findings: [finding], notices: [] }
    : toEvaluation(requirement, itemNumber, rule.group, () => finding);
}

/** Confere gTribCompraGov contra a indicação de compra governamental no cabeçalho da nota. */
function evaluateGovPurchaseGroup(
  itemNumber: number,
  ibsCbs: ParsedIbsCbsGroup,
  codes: ItemCodes | null,
  isGovPurchase: boolean,
  context: RequirementContext,
): readonly AuditFinding[] {
  const field = "IBSCBS.gIBSCBS.gTribCompraGov";
  const isPresent = ibsCbs.specialGroups.includes("gTribCompraGov");

  if (isPresent && !isGovPurchase) {
    return [
      createGroupFinding("CR001.undue.gTribCompraGov", itemNumber, context, {
        field,
        problem:
          "grupo gTribCompraGov informado, embora a nota não indique compra governamental (gCompraGov).",
        isMissing: false,
        validation: GOV_PURCHASE_VALIDATIONS.notAllowed,
        action: FINDING_ACTIONS.undueGovGroup,
      }),
    ];
  }
  if (
    !isPresent &&
    isGovPurchase &&
    ibsCbs.details !== null &&
    codes?.cst.flags.requiresTaxation === true
  ) {
    return [
      createGroupFinding("CR001.missing.gTribCompraGov", itemNumber, context, {
        field,
        problem:
          "grupo gTribCompraGov ausente, embora a nota indique compra governamental (gCompraGov).",
        isMissing: true,
        validation: GOV_PURCHASE_VALIDATIONS.missing,
        action: FINDING_ACTIONS.missingGovGroup,
        reference: { officialTable: "cst" },
      }),
    ];
  }
  return [];
}

/**
 * CR001 — Confere a presença do grupo IBSCBS no item e dos grupos que o CST e o cClassTrib exigem
 * ou proíbem nas tabelas oficiais. A falta de IBSCBS, gIBSCBS e gIBSCBSMono também depende da
 * finalidade, do regime do emitente e da data de emissão: só gera erro quando a exigência é
 * certa; na dúvida, devolve aviso NOT_CHECKED. IBSCBS indevido em NF-e de ajuste ou de MEI gera
 * um único achado no item. O regime confirmado pelo usuário só conta na falta de IBSCBS.
 */
export function evaluateCr001(
  item: ParsedNfeItem,
  document: ParsedNfeDocumentMeta,
  answers: NoteAnswers = {},
): Cr001Evaluation {
  const { itemNumber, ibsCbs } = item;
  const declaredContext = buildContext(document);

  if (!ibsCbs) {
    const { requirement, context, isRegimeConfirmed } = resolveWithConfirmedRegime(
      item,
      declaredContext,
      answers,
    );
    const evaluation = toEvaluation(requirement, itemNumber, "IBSCBS", (issuedAt) => {
      const mayBeIndividual = mayBeUnobligedIndividual(context, issuedAt);
      return createFinding(
        isSimplesIssuer(context) ? "CR001.missingIbsCbsSimples" : "CR001.missingIbsCbs",
        {
          issuedAt,
          itemNumber,
          field: "IBSCBS",
          message: buildMissingIbsCbsMessage(itemNumber, issuedAt, mayBeIndividual),
          expected: "Grupo <IBSCBS> preenchido",
          found: "ausente",
          legalBasis: buildCr001LegalBasis(issuedAt, { citesIndividualStart: mayBeIndividual }),
          action: FINDING_ACTIONS.missingIbsCbs(
            !isInPeriod("nonIcmsObligation", issuedAt),
            MISSING_SIMPLES_TAXES[getSimplesModality(context.document)] ?? null,
            mayBeIndividual,
          ),
          rejection: sefazRejection(MISSING_IBSCBS_VALIDATION, issuedAt),
          ...(isRegimeConfirmed ? { confirmedBy: ["issuerRegime"] as const } : {}),
        },
      );
    });
    return isRegimeConfirmed
      ? { ...evaluation, uses: [{ question: "issuerRegime", effect: "applied" }] }
      : evaluation;
  }

  const context = declaredContext;
  const undue = evaluateUndueIbsCbs(itemNumber, context);
  if (isIbsCbsContentUnchecked(document)) {
    // O grupo não deveria estar na nota: apontar erros dentro dele daria instruções contraditórias.
    return {
      findings: undue.finding !== null ? [undue.finding] : [],
      notices: undue.notice !== null ? [undue.notice] : [],
    };
  }

  // CST inexistente ou ausente é apontado pela CR002; sem ele, não há indicador a conferir.
  const codes = findItemCodes(ibsCbs);
  const evaluations =
    codes === null
      ? []
      : GROUP_RULES.map((rule) => evaluateGroupRule(rule, itemNumber, ibsCbs, codes, context));

  const simples = evaluateSimplesItem(item, document);

  return {
    findings: [
      ...simples.findings,
      ...evaluations.flatMap((evaluation) => evaluation.findings),
      ...evaluateGovPurchaseGroup(
        itemNumber,
        ibsCbs,
        codes,
        document.govPurchase !== null,
        context,
      ),
    ],
    notices: [
      ...(undue.notice !== null ? [undue.notice] : []),
      ...simples.notices,
      ...evaluations.flatMap((evaluation) => evaluation.notices),
    ],
  };
}
