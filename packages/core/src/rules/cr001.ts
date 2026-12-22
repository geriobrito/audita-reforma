import { findClassTrib, findCst } from "@audita-reforma/dados";
import type { ClassTribEntry, CstEntry, IsoDate } from "@audita-reforma/dados";
import { toCalendarDate } from "../calendar-date.js";
import type {
  AuditFinding,
  AuditNotice,
  ParsedIbsCbsGroup,
  ParsedNfeDocumentMeta,
  ParsedNfeItem,
} from "../types.js";
import { GOV_PURCHASE_VALIDATIONS, GROUP_RULES } from "./group-rules.js";
import type { GroupRule } from "./group-rules.js";
import { buildCr001LegalBasis } from "./legal-basis.js";
import type { RuleTableReference } from "./legal-basis.js";
import { describeRejection } from "./tax-slice.js";

export interface Cr001Evaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
}

/** LC 214/2025, art. 544, VI: os demais dispositivos produzem efeitos a partir desta data. */
const LAW_EFFECTIVE_DATE = "2026-01-01";
/** Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, I: início da obrigatoriedade da NF-e, modelo 55. */
const NFE_MANDATORY_DATE = "2026-08-03";
/** Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 4º: sujeito passivo não contribuinte do ICMS. */
const NON_ICMS_MANDATORY_DATE = "2026-12-01";
/** Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 3º c/c inciso XIV: importação de bens materiais. */
const IMPORT_MANDATORY_DATE = "2027-01-01";
/**
 * Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 1º, II (redação do Ato Conjunto nº 7/2026):
 * optantes pelo Simples Nacional. Em 2026, ver também a LC 214/2025, art. 348, III, "c".
 */
const SIMPLES_MANDATORY_DATE = "2027-03-01";
/** Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 2º: tributação monofásica de combustíveis. */
const MONOPHASIC_MANDATORY_DATE = "2027-01-01";
/**
 * NT 2025.002 v1.60, cronograma: nesta data a regra UB116-10 perde, em produção, a exceção da
 * nota de débito por perda em estoque (tpNFDebito=07).
 */
const REVERSAL_EXCEPTION_END_DATE = "2027-03-22";

// Domínios do esquema oficial (PL_010i v1.03, leiauteNFe_v4.00.xsd).
const ISSUE_PURPOSES = /^[1-6]$/;
const TAX_REGIME_CODES = /^[1-4]$/;
const IBS_CBS_REGIME_TYPES = /^[1-4]$/;
const CREDIT_NOTE_TYPES = /^0[1-6]$/;
const DEBIT_NOTE_TYPES = /^0[1-9]$/;
const CFOP_CODES = /^[123567]\d{3}$/;

type NoticeGroup = "IBSCBS" | GroupRule["group"];

/** Dados da nota que definem se o grupo é exigível. */
interface RequirementContext {
  readonly issuedAt: IsoDate | null;
  readonly issuePurpose: string | null;
  readonly creditNoteType: string | null;
  readonly debitNoteType: string | null;
  readonly taxRegimeCode: string | null;
  readonly ibsCbsRegimeType: string | null;
}

/**
 * Exigibilidade do grupo: `waived` só com dispensa certa; `uncertain` vira aviso NOT_CHECKED;
 * `required` vira erro.
 */
type Requirement =
  | { readonly kind: "waived" }
  | { readonly kind: "uncertain"; readonly reason: string }
  | { readonly kind: "required"; readonly issuedAt: IsoDate };

const WAIVED: Requirement = { kind: "waived" };
const NOTHING: Cr001Evaluation = { findings: [], notices: [] };

function uncertain(reason: string): Requirement {
  return { kind: "uncertain", reason };
}

function buildContext(document: ParsedNfeDocumentMeta): RequirementContext {
  return {
    issuedAt: toCalendarDate(document.issuedAt),
    issuePurpose: document.issuePurpose ?? null,
    creditNoteType: document.creditNoteType ?? null,
    debitNoteType: document.debitNoteType ?? null,
    taxRegimeCode: document.issuer?.taxRegimeCode ?? null,
    ibsCbsRegimeType: document.issuer?.ibsCbsRegimeType ?? null,
  };
}

/** Nomeia as tags ausentes ou fora do domínio que impedem definir a exigência. */
function findUnusableTags(context: RequirementContext): readonly string[] {
  const isInvalidOptional = (value: string | null, domain: RegExp): boolean =>
    value !== null && !domain.test(value);

  const unusable: string[] = [];
  if (context.issuedAt === null) {
    unusable.push("dhEmi");
  }
  if (context.issuePurpose === null || !ISSUE_PURPOSES.test(context.issuePurpose)) {
    unusable.push("finNFe");
  }
  if (context.taxRegimeCode === null || !TAX_REGIME_CODES.test(context.taxRegimeCode)) {
    unusable.push("CRT");
  }
  if (isInvalidOptional(context.creditNoteType, CREDIT_NOTE_TYPES)) {
    unusable.push("tpNFCredito");
  }
  if (isInvalidOptional(context.debitNoteType, DEBIT_NOTE_TYPES)) {
    unusable.push("tpNFDebito");
  }
  if (isInvalidOptional(context.ibsCbsRegimeType, IBS_CBS_REGIME_TYPES)) {
    unusable.push("tpRegimeIBSCBS");
  }
  return unusable;
}

function describeUnusableTags(tags: readonly string[]): string {
  return `não é possível saber se o grupo é exigido, porque há dado ausente ou inválido em: ${tags.join(", ")}`;
}

/** Exigibilidade do grupo IBSCBS. A primeira condição atendida decide. */
function resolveIbsCbsRequirement(
  item: ParsedNfeItem,
  context: RequirementContext,
): Requirement {
  const { issuedAt, issuePurpose, taxRegimeCode, creditNoteType, debitNoteType } = context;

  // NT 2025.002 v1.61, regra UB12-05: a NF-e de ajuste não pode levar o grupo.
  if (issuePurpose === "3") {
    return WAIVED;
  }
  // NT 2026.005 v1.01: o MEI (CRT=4) não deve informar o grupo.
  if (taxRegimeCode === "4") {
    return WAIVED;
  }
  if (issuedAt !== null) {
    if (issuedAt < LAW_EFFECTIVE_DATE) {
      return WAIVED;
    }
    if ((taxRegimeCode === "1" || taxRegimeCode === "2") && issuedAt < SIMPLES_MANDATORY_DATE) {
      return WAIVED;
    }
  }

  const unusableTags = findUnusableTags(context);
  if (issuedAt === null || unusableTags.length > 0) {
    return uncertain(describeUnusableTags(unusableTags));
  }

  // Ato Conjunto nº 4/2026 (obrigatória desde 03/08/2026) x cronograma da NT 2025.002
  // ("permanece obrigatório conforme a legislação vigente" desde janeiro de 2026).
  if (issuedAt < NFE_MANDATORY_DATE) {
    return uncertain(
      "entre 01/01/2026 e 02/08/2026 as fontes oficiais divergem sobre a obrigação: o Ato Conjunto RFB/CGIBS nº 4/2026 a inicia em 03/08/2026, e a NT 2025.002 a considera vigente desde janeiro",
    );
  }
  // NT 2025.002 v1.61, regra UB12-10, exceção 1.
  if (issuePurpose === "2" || issuePurpose === "4") {
    return uncertain(
      "em nota complementar ou de devolução, a exigência depende da data de emissão da NF-e referenciada (NT 2025.002, regra UB12-10, exceção 1)",
    );
  }
  // NT 2026.005 v1.01: retorno por recusa espelha o item da nota de fornecimento.
  if (creditNoteType === "03" || creditNoteType === "06" || debitNoteType === "09") {
    return uncertain(
      "em retorno por recusa, o grupo deve espelhar o item da NF-e de fornecimento referenciada (NT 2026.005)",
    );
  }
  // NT 2025.002 v1.61, regra UB12-10, exceção 2; Ato Conjunto nº 4/2026, art. 1º, § 2º.
  // A Tabela de Combustíveis Sujeitos à Tributação Monofásica não está em packages/dados.
  if ((item.anpProductCode ?? null) !== null) {
    return uncertain(
      "o item tem código da ANP (cProdANP), e a exigência depende de o combustível estar na tabela oficial de tributação monofásica, que esta versão não consulta",
    );
  }
  // CFOP 3xxx são entradas do exterior; o grupo inclui casos que não são importação.
  if (issuedAt < IMPORT_MANDATORY_DATE) {
    const cfop = item.cfop ?? null;
    if (cfop === null || !CFOP_CODES.test(cfop)) {
      return uncertain(
        "sem um CFOP válido, não é possível saber se é importação, cuja obrigação só começa em 01/01/2027",
      );
    }
    if (cfop.startsWith("3")) {
      return uncertain(
        `o CFOP ${cfop} indica entrada do exterior, e na importação de bens materiais a obrigação só começa em 01/01/2027 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 3º)`,
      );
    }
  }

  // CRT=3 com opção pendente pelo Simples (tpRegimeIBSCBS 2, 3 ou 4) segue aqui como os demais:
  // a NT 2026.005 v1.01, item 2.1, o trata como regime regular "para todos os fins".
  return { kind: "required", issuedAt };
}

/** NT 2025.002 v1.61: exceção comum às regras UB13-30 (exceção 1) e UB13-40. */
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
  const isSimplesWithoutRegime =
    context.taxRegimeCode === "1" && context.ibsCbsRegimeType === null;

  // NT 2026.005 v1.01: o Simples sem tpRegimeIBSCBS informa gTribSN no lugar de gIBSCBS.
  if (isSimplesWithoutRegime && hasSimplesGroup) {
    return WAIVED;
  }
  if (mirrorsAnotherInvoice(context)) {
    return uncertain(
      "a rejeição 1022 não se aplica a devolução, retorno por recusa ou perda em estoque (NT 2025.002, regra UB13-30, exceção 1); confira o item com a nota de origem",
    );
  }
  // NT 2025.002 v1.61, regra UB13-30, exceção 2.
  if (isSimplesWithoutRegime) {
    return uncertain(
      "a rejeição 1022 não se aplica ao Simples Nacional (CRT=1) sem tpRegimeIBSCBS (NT 2025.002, regra UB13-30, exceção 2); confira se o grupo do Simples (gTribSN) é devido",
    );
  }

  const unusableTags = findUnusableTags(context);
  if (issuedAt === null || unusableTags.length > 0) {
    return uncertain(describeUnusableTags(unusableTags));
  }
  if (issuedAt < LAW_EFFECTIVE_DATE) {
    return uncertain("em 2025 o preenchimento dos campos de IBS/CBS era facultativo (NT 2025.002)");
  }

  return { kind: "required", issuedAt };
}

/** Exigibilidade de gIBSCBSMono quando o CST exige tributação monofásica (regra UB13-40). */
function resolveMonophasicRequirement(context: RequirementContext): Requirement {
  const { issuedAt, taxRegimeCode } = context;

  if (mirrorsAnotherInvoice(context)) {
    return uncertain(
      "a rejeição 1116 não se aplica a devolução, retorno por recusa ou perda em estoque (NT 2025.002, regra UB13-40, exceção); confira o item com a nota de origem",
    );
  }
  const unusableTags = findUnusableTags(context);
  if (issuedAt === null || unusableTags.length > 0) {
    return uncertain(describeUnusableTags(unusableTags));
  }
  if (issuedAt < MONOPHASIC_MANDATORY_DATE) {
    return uncertain(
      "a obrigação de informar a tributação monofásica de combustíveis só começa em 01/01/2027 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 2º)",
    );
  }
  if ((taxRegimeCode === "1" || taxRegimeCode === "2") && issuedAt < SIMPLES_MANDATORY_DATE) {
    return uncertain(
      "para o optante pelo Simples Nacional, a obrigação só começa em 01/03/2027 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 1º, II)",
    );
  }
  if (taxRegimeCode === "4") {
    return uncertain("o MEI (CRT=4) não deve informar o grupo IBSCBS (NT 2026.005)");
  }
  return { kind: "required", issuedAt };
}

function buildMissingIbsCbsMessage(itemNumber: number, issuedAt: IsoDate): string {
  // O XML não identifica com segurança o emitente que não é contribuinte do ICMS.
  const nonIcmsCaveat =
    issuedAt < NON_ICMS_MANDATORY_DATE
      ? " Ressalva: se o emitente não é contribuinte do ICMS, a obrigação só começa em 01/12/2026."
      : "";
  return `Item ${itemNumber}: grupo IBSCBS ausente no XML da NF-e. Contraria a legislação: o grupo já era obrigatório na data de emissão. A rejeição 1115 ainda não está ativa em produção (NT 2025.002 v1.61), por isso a SEFAZ pode autorizar a nota mesmo assim.${nonIcmsCaveat}`;
}

function toNotice(itemNumber: number, group: NoticeGroup, reason: string): AuditNotice {
  const label = group === "gIBSCBS" ? "subgrupo gIBSCBS" : `grupo ${group}`;
  return {
    code: "NOT_CHECKED",
    itemNumber,
    group,
    message: `Item ${itemNumber}: ${label} ausente, mas a exigência não foi conferida: ${reason}.`,
  };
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
      return { findings: [], notices: [toNotice(itemNumber, group, requirement.reason)] };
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
  readonly code: string;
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
      reference: { officialTable: "cst" },
    };
  }
  const { classTrib } = codes;
  return classTrib === null
    ? null
    : {
        isRequired: rule.requires(classTrib),
        code: `o cClassTrib ${classTrib.code} (${classTrib.name})`,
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
  itemNumber: number,
  context: RequirementContext,
  detail: {
    readonly field: string;
    readonly problem: string;
    readonly consequence: string;
    readonly isMissing: boolean;
    readonly reference?: RuleTableReference;
  },
): AuditFinding {
  const tag = `<${detail.field.split(".").at(-1)}>`;
  return {
    ruleCode: "CR001",
    severity: "error",
    itemNumber,
    field: detail.field,
    message: `Item ${itemNumber}: ${detail.problem} ${detail.consequence}`,
    expected: detail.isMissing ? `Grupo ${tag} preenchido` : `Grupo ${tag} não informado`,
    found: detail.isMissing ? "ausente" : "informado",
    legalBasis: buildCr001LegalBasis(context.issuedAt ?? undefined, detail.reference),
  };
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

  if (isPresent) {
    const { issuedAt } = context;
    if (
      rule.group === "gEstornoCred" &&
      context.debitNoteType === "07" &&
      (issuedAt === null || issuedAt < REVERSAL_EXCEPTION_END_DATE)
    ) {
      return {
        findings: [],
        notices: [
          {
            code: "NOT_CHECKED",
            itemNumber,
            group: rule.group,
            message: `Item ${itemNumber}: grupo gEstornoCred informado, embora ${code} não o admita. Não foi apontado como erro porque a rejeição 1172 só passa a valer para nota de débito por perda em estoque em 22/03/2027 (NT 2025.002 v1.60).`,
          },
        ],
      };
    }
    return {
      findings: [
        createGroupFinding(itemNumber, context, {
          field,
          problem: `grupo ${rule.group} (${rule.purpose}) informado, embora ${code} não o admita.`,
          consequence: describeRejection(rule.notAllowed),
          isMissing: false,
          reference,
        }),
      ],
      notices: [],
    };
  }

  const finding = createGroupFinding(itemNumber, context, {
    field,
    problem: `grupo ${rule.group} (${rule.purpose}) ausente, embora ${code} o exija.`,
    consequence:
      rule.group === "gIBSCBSMono"
        ? "Contraria a legislação: o grupo já era obrigatório na data de emissão. A rejeição 1116 ainda não está ativa em produção (NT 2025.002 v1.61), por isso a SEFAZ pode autorizar a nota mesmo assim."
        : describeRejection(rule.missing),
    isMissing: true,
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
      createGroupFinding(itemNumber, context, {
        field,
        problem:
          "grupo gTribCompraGov informado, embora a nota não indique compra governamental (gCompraGov).",
        consequence: describeRejection(GOV_PURCHASE_VALIDATIONS.notAllowed),
        isMissing: false,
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
      createGroupFinding(itemNumber, context, {
        field,
        problem:
          "grupo gTribCompraGov ausente, embora a nota indique compra governamental (gCompraGov).",
        consequence: describeRejection(GOV_PURCHASE_VALIDATIONS.missing),
        isMissing: true,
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
 * certa; na dúvida, devolve aviso NOT_CHECKED.
 */
export function evaluateCr001(
  item: ParsedNfeItem,
  document: ParsedNfeDocumentMeta,
): Cr001Evaluation {
  const { itemNumber, ibsCbs } = item;
  const context = buildContext(document);

  if (!ibsCbs) {
    return toEvaluation(
      resolveIbsCbsRequirement(item, context),
      itemNumber,
      "IBSCBS",
      (issuedAt) => ({
        ruleCode: "CR001",
        severity: "error",
        itemNumber,
        field: "IBSCBS",
        message: buildMissingIbsCbsMessage(itemNumber, issuedAt),
        expected: "Grupo <IBSCBS> preenchido",
        found: "ausente",
        legalBasis: buildCr001LegalBasis(issuedAt),
      }),
    );
  }

  // CST inexistente ou ausente é apontado pela CR002; sem ele, não há indicador a conferir.
  const codes = findItemCodes(ibsCbs);
  const evaluations =
    codes === null
      ? []
      : GROUP_RULES.map((rule) => evaluateGroupRule(rule, itemNumber, ibsCbs, codes, context));

  return {
    findings: [
      ...evaluations.flatMap((evaluation) => evaluation.findings),
      ...evaluateGovPurchaseGroup(
        itemNumber,
        ibsCbs,
        codes,
        document.govPurchase !== null,
        context,
      ),
    ],
    notices: evaluations.flatMap((evaluation) => evaluation.notices),
  };
}
