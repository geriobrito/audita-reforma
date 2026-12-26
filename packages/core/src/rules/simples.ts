import { findClassTrib, findCst } from "@audita-reforma/dados";
import type { CstEntry, IsoDate } from "@audita-reforma/dados";
import { formatIsoDateBr, toCalendarDate } from "../calendar-date.js";
import type {
  AuditFinding,
  AuditNotice,
  ParsedIbsCbsGroup,
  ParsedNfe,
  ParsedNfeDocumentMeta,
  ParsedNfeItem,
} from "../types.js";
import { FINDING_ACTIONS, NOTICE_ACTIONS } from "./actions.js";
import { buildSimplesGroupLegalBasis } from "./legal-basis.js";
import { createFinding, createNotice } from "./registry/create.js";
import type { NoticeId } from "./registry/create.js";
import {
  getSimplesModality,
  getSimplesPeriod,
  isOrdinarySupply,
  isRegularGroupMisplaced,
  listOperationDates,
} from "./simples-regime.js";
import type { SimplesModality } from "./simples-regime.js";

/**
 * Simples Nacional na NF-e: estrutura do grupo gTribSN conforme o regime que a nota declara (NT
 * 2026.005 v1.01, itens 2.1 a 2.4). É erro só a falta do grupo que ato conjunto e resolução do
 * CGSN exigem do optante; o que só a NT prevê, sem rejeição própria, é aviso. Percentuais e valores
 * não são recalculados: dependem da receita de 12 meses (RBT12), que a nota não traz.
 */

/** Valores de cAtivSN no esquema oficial (PL_010i v1.03, leiauteNFe_v4.00.xsd). */
const ACTIVITY_CODES = /^(?:0[1-4]|90)$/;

const MODALITY_LABELS: Partial<Record<SimplesModality, string>> = {
  pure: "Simples Nacional sem regime regular de IBS e CBS (CRT 1)",
  excess: "Simples Nacional com excesso de sublimite, sem regime regular (CRT 2)",
  hybrid: "Simples Nacional com regime regular de IBS e CBS (tpRegimeIBSCBS 1)",
  pendingPure: "opção pendente pelo Simples Nacional (CRT 3 e tpRegimeIBSCBS 2)",
  pendingExcess:
    "opção pendente pelo Simples Nacional, com excesso de sublimite (CRT 3 e tpRegimeIBSCBS 3)",
  pendingHybrid:
    "opção pendente pelo Simples Nacional, com regime regular de IBS e CBS (CRT 3 e tpRegimeIBSCBS 4)",
  regular: "regime normal, sem opção pelo Simples Nacional (CRT 3)",
};

/** Modalidades cuja nota leva gTribSN, e se ele inclui o IBS. */
const EXPECTED_SIMPLES_TAXES: Partial<
  Record<SimplesModality, { readonly hasIbs: boolean; readonly isRequired: boolean }>
> = {
  pure: { hasIbs: true, isRequired: true },
  excess: { hasIbs: false, isRequired: true },
  // A exigência vem da Resolução CGSN nº 140, art. 59-A, mas o Ato Conjunto só cita optantes.
  pendingPure: { hasIbs: true, isRequired: false },
  pendingExcess: { hasIbs: false, isRequired: false },
};

export interface SimplesEvaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
}

const NOTHING: SimplesEvaluation = { findings: [], notices: [] };

type NoticeDetail = Pick<AuditNotice, "group" | "message" | "action" | "tax"> & {
  readonly id: NoticeId;
};

function toNotice(itemNumber: number | null, detail: NoticeDetail): AuditNotice {
  const { id, message, ...rest } = detail;
  return createNotice(id, {
    itemNumber,
    ...rest,
    message: itemNumber === null ? message : `Item ${itemNumber}: ${message}`,
  });
}

const describeModality = (modality: SimplesModality): string => MODALITY_LABELS[modality] ?? "";

function buildUncheckedValuesNotice(document: ParsedNfeDocumentMeta): NoticeDetail {
  const postponed =
    getSimplesPeriod(document) === "postponed"
      ? " Também não há ato que diga como o acordo do STF (ADIs 8.053 e 8.071) se aplica ao Simples em janeiro e fevereiro de 2027."
      : "";
  return {
    id: "CR001.simplesValues",
    group: "gTribSN",
    message: `percentuais e valores de IBS e CBS no Simples Nacional (gTribSN) não conferidos. Eles dependem da receita dos últimos 12 meses (RBT12), que a nota não traz, e a NT 2026.005 não publica a fórmula do valor.${postponed}`,
    action: NOTICE_ACTIONS.simplesValues,
  };
}

/** gTribSN em nota que não o leva, ou null quando ele cabe. */
function findUnexpectedSimplesGroup(
  modality: SimplesModality,
  cst: CstEntry | undefined,
): NoticeDetail | null {
  const problem =
    cst?.flags.monophasic === true
      ? `embora o CST ${cst.code} seja de tributação monofásica, que usa só gIBSCBSMono`
      : ["hybrid", "pendingHybrid", "regular"].includes(modality)
        ? `embora a nota declare ${describeModality(modality)}`
        : null;
  return problem === null
    ? null
    : {
        id: "CR001.unexpectedSimplesGroup",
        group: "gTribSN",
        message: `grupo do Simples Nacional (gTribSN) informado, ${problem}. A NT 2026.005 (item 2.3) manda não informá-lo nesse caso, mas não prevê rejeição. O conteúdo do grupo não foi conferido.`,
        action: NOTICE_ACTIONS.unexpectedSimplesGroup,
      };
}

function evaluateIbsShare(modality: SimplesModality, hasIbs: boolean): readonly NoticeDetail[] {
  const expected = EXPECTED_SIMPLES_TAXES[modality];
  if (expected === undefined || expected.hasIbs === hasIbs) {
    return [];
  }
  return [
    expected.hasIbs
      ? {
          id: "CR001.simplesIbsMissing",
          group: "gTribSN",
          tax: "IBS",
          message: `grupo gTribSN sem o IBS (gIBSSN). A nota declara ${describeModality(modality)}, e a NT 2026.005 (item 2.3) pede IBS e CBS. Não foi apontado como erro: o esquema trata o IBS como opcional, e a última faixa de receita das tabelas do Simples não tem IBS.`,
          action: NOTICE_ACTIONS.simplesIbsMissing,
        }
      : {
          id: "CR001.simplesIbsUnexpected",
          group: "gTribSN",
          tax: "IBS",
          message: `grupo gTribSN com o IBS (gIBSSN). A nota declara ${describeModality(modality)}, e a NT 2026.005 (item 2.3) pede só a CBS nesse grupo, porque o IBS vai em gIBSCBS. Não há rejeição prevista.`,
          action: NOTICE_ACTIONS.simplesIbsUnexpected,
        },
  ];
}

function buildMissingGroupFinding(
  itemNumber: number,
  modality: SimplesModality,
  cst: CstEntry,
  hasRegularGroup: boolean,
  issuedAt: IsoDate | null,
): AuditFinding {
  const taxes = EXPECTED_SIMPLES_TAXES[modality]?.hasIbs === true ? "IBS e CBS" : "CBS";
  const misplaced =
    modality === "pure" && hasRegularGroup
      ? " A nota trouxe gIBSCBS no lugar dele: é o mesmo problema, detalhado em um aviso do item."
      : "";
  return createFinding("CR001.missing.gTribSN", {
    issuedAt,
    itemNumber,
    field: "IBSCBS.gTribSN",
    message: `Item ${itemNumber}: grupo do Simples Nacional (gTribSN) ausente. A nota declara ${describeModality(modality)}, e o CST ${cst.code} (${cst.description}) exige tributação. Contraria a legislação: desde 01/03/2027, a NF-e do optante informa percentuais e valores de ${taxes} no Simples.${misplaced} As notas técnicas não preveem rejeição para essa falta, por isso a SEFAZ pode autorizar a nota mesmo assim.`,
    expected: "Grupo <gTribSN> preenchido",
    found: "ausente",
    legalBasis: buildSimplesGroupLegalBasis(),
    action: FINDING_ACTIONS.missingSimplesGroup(taxes, modality === "pure" && hasRegularGroup),
  });
}

function evaluateMissingSimplesGroup(
  itemNumber: number,
  modality: SimplesModality,
  ibsCbs: ParsedIbsCbsGroup,
  cst: CstEntry | undefined,
  issuedAt: IsoDate | null,
): SimplesEvaluation {
  const expected = EXPECTED_SIMPLES_TAXES[modality];
  // CST 620: a falta de gIBSCBSMono é apontada à parte, e gTribSN não é devido.
  if (expected === undefined || cst?.flags.monophasic === true) {
    return NOTHING;
  }
  if (cst?.flags.requiresTaxation === true && expected.isRequired) {
    const finding = buildMissingGroupFinding(
      itemNumber,
      modality,
      cst,
      ibsCbs.details !== null,
      issuedAt,
    );
    return { findings: [finding], notices: [] };
  }
  const reason =
    cst === undefined
      ? "sem um CST da tabela oficial, não é possível saber se a operação exige tributação"
      : cst.flags.requiresTaxation
        ? `a nota declara ${describeModality(modality)}. A Resolução CGSN nº 140/2018 (art. 59-A) manda o optante pendente preencher os campos do Simples, mas o Ato Conjunto RFB/CGIBS nº 4/2026, que fixa a data da NF-e do Simples, só cita os optantes`
        : `a NT 2026.005 (item 2.3) não diz se o grupo é devido com o CST ${cst.code} (${cst.description}), que não exige tributação`;
  return {
    findings: [],
    notices: [
      toNotice(itemNumber, {
        id:
          cst === undefined
            ? "CR001.simplesUnknownCst"
            : cst.flags.requiresTaxation
              ? "CR001.pendingSimplesGroup"
              : "CR001.simplesUntaxedCst",
        group: "gTribSN",
        message: `grupo do Simples Nacional (gTribSN) ausente, mas a exigência não foi conferida: ${reason}.`,
        action:
          cst === undefined
            ? NOTICE_ACTIONS.simplesUnknownCst
            : cst.flags.requiresTaxation
              ? NOTICE_ACTIONS.pendingSimplesGroup
              : NOTICE_ACTIONS.simplesUntaxedCst,
      }),
    ],
  };
}

function evaluateActivityCode(
  modality: SimplesModality,
  code: string | null,
): readonly NoticeDetail[] {
  if (modality === "regular") {
    return code === null
      ? []
      : [
          {
            id: "CR001.unexpectedActivityCode",
            group: "cAtivSN",
            message: `código de atividade do Simples Nacional (cAtivSN) informado, embora a nota declare ${describeModality(modality)}. A NT 2026.005 (campo I17d) só o prevê para optante ou para opção pendente, mas não prevê rejeição.`,
            action: NOTICE_ACTIONS.unexpectedActivityCode,
          },
        ];
  }
  if (code !== null && ACTIVITY_CODES.test(code)) {
    return [];
  }
  return [
    {
      id: "CR001.missingActivityCode",
      group: "cAtivSN",
      message: `código de atividade do Simples Nacional (cAtivSN) ${code === null ? "ausente" : "fora da lista oficial (01, 02, 03, 04 e 90)"}. A nota declara ${describeModality(modality)}, e a NT 2026.005 (item 2.2) manda informá-lo em cada item, mas não prevê rejeição.`,
      action: NOTICE_ACTIONS.missingActivityCode,
    },
  ];
}

/** tpRBSN da tabela oficial: "Fornecimento incompatível com o Simples". */
const INCOMPATIBLE_REVENUE_TYPE = 9;
/**
 * Fora da conferência: a tabela oficial (IT 2025.002 v1.80) traz tpRBSN 9 nestes códigos, mas a NT
 * 2026.005 v1.01 (item 2.3) prevê o CST 620 na nota do Simples. Sem fonte que resolva o conflito,
 * a nota recebe um aviso que o explica, e não o de código incompatível.
 */
const CONFLICTING_MONOPHASIC_CODES: ReadonlySet<string> = new Set([
  "620001",
  "620002",
  "620003",
  "620004",
  "620005",
]);

/**
 * Confere o cClassTrib contra a coluna tpRBSN da tabela oficial. É aviso, e só desde 01/03/2027:
 * em janeiro e fevereiro, a exigência da NF-e do Simples não está em vigor (ou não está clara, para quem
 * tem regime regular), e o código fica não conferido.
 * Código que a tabela não admite na NF-e ou no CST já é erro da CR003.
 */
function evaluateRevenueType(
  ibsCbs: ParsedIbsCbsGroup,
  document: ParsedNfeDocumentMeta,
): readonly NoticeDetail[] {
  const entry = ibsCbs.cClassTrib !== null ? findClassTrib(ibsCbs.cClassTrib) : undefined;
  if (
    entry?.simplesNacionalGrossRevenueType !== INCOMPATIBLE_REVENUE_TYPE ||
    entry.cst !== ibsCbs.cst ||
    !entry.documents.nfe
  ) {
    return [];
  }
  const modality = getSimplesModality(document);
  const period = getSimplesPeriod(document);
  const isPending = modality === "pendingPure" || modality === "pendingExcess";
  const isSimples =
    ["pure", "excess", "hybrid"].includes(modality) ||
    (isPending && ibsCbs.specialGroups.includes("gTribSN"));
  if (
    !isSimples ||
    !isOrdinarySupply(document) ||
    (period !== "postponed" && period !== "inForce")
  ) {
    return [];
  }
  const code = `cClassTrib ${entry.code}`;
  if (CONFLICTING_MONOPHASIC_CODES.has(entry.code)) {
    return [
      {
        id: "CR001.divergentSimplesCode",
        group: "cClassTrib",
        message: `uso do ${code} no Simples Nacional não conferido, porque as fontes oficiais divergem: a tabela do IT 2025.002 v1.80 o classifica como incompatível com o Simples (tpRBSN 9), e a NT 2026.005 (item 2.3) prevê a tributação monofásica (CST 620) na nota do optante.`,
        action: NOTICE_ACTIONS.divergentSimplesCode,
      },
    ];
  }
  if (period === "postponed") {
    const reason =
      modality === "hybrid"
        ? "o Comunicado Conjunto RFB/CGIBS de 23/12/2026 indica que o optante com regime regular de IBS e CBS já deve fazer o destaque em janeiro e fevereiro de 2027, mas nenhum ato confirma a exigência"
        : "a NF-e do optante sem regime regular só é obrigatória a partir de 01/03/2027 (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, § 1º)";
    return [
      {
        id: "CR001.postponedSimplesCode",
        group: "cClassTrib",
        message: `uso do ${code} no Simples Nacional não conferido: ${reason}, e a classificação da tabela oficial para o Simples (tpRBSN) só é conferida desde 01/03/2027.`,
        action: NOTICE_ACTIONS.postponedSimplesCode,
      },
    ];
  }
  return [
    {
      id: "CR001.incompatibleSimplesCode",
      group: "cClassTrib",
      message: `o ${code} (${entry.name}) consta na tabela oficial como fornecimento incompatível com o Simples Nacional (tpRBSN 9, IT 2025.002 v1.80), e a nota declara ${describeModality(modality)}. As notas técnicas não preveem rejeição para esse caso.`,
      action: NOTICE_ACTIONS.incompatibleSimplesCode,
    },
  ];
}

/** Confere, no item com IBSCBS, os grupos e o código de atividade contra o regime declarado. */
export function evaluateSimplesItem(
  item: ParsedNfeItem,
  document: ParsedNfeDocumentMeta,
): SimplesEvaluation {
  const { itemNumber, ibsCbs } = item;
  if (ibsCbs === null) {
    return NOTHING;
  }
  const modality = getSimplesModality(document);
  const hasGroup = ibsCbs.specialGroups.includes("gTribSN");
  const uncheckedValues = hasGroup
    ? [toNotice(itemNumber, buildUncheckedValuesNotice(document))]
    : [];
  const revenueType = evaluateRevenueType(ibsCbs, document).map((detail) =>
    toNotice(itemNumber, detail),
  );
  const isChecked =
    getSimplesPeriod(document) === "inForce" &&
    isOrdinarySupply(document) &&
    !["mei", "inconsistent", "unknown"].includes(modality);
  if (!isChecked) {
    return { findings: [], notices: [...uncheckedValues, ...revenueType] };
  }

  const cst = ibsCbs.cst !== null ? findCst(ibsCbs.cst) : undefined;
  const details: NoticeDetail[] = [];
  let missing = NOTHING;
  if (hasGroup) {
    const unexpected = findUnexpectedSimplesGroup(modality, cst);
    if (unexpected !== null) {
      details.push(unexpected);
    } else {
      details.push(
        buildUncheckedValuesNotice(document),
        ...evaluateIbsShare(modality, (ibsCbs.simplesTaxes?.ibs ?? null) !== null),
      );
    }
  } else {
    missing = evaluateMissingSimplesGroup(
      itemNumber,
      modality,
      ibsCbs,
      cst,
      toCalendarDate(document.issuedAt),
    );
  }

  // Com CST que não admite gIBSCBS, ele já é erro (rejeição 1021).
  if (
    isRegularGroupMisplaced(document) &&
    ibsCbs.details !== null &&
    cst?.flags.requiresTaxation !== false
  ) {
    details.push({
      id: "CR001.unexpectedRegularGroup",
      group: "gIBSCBS",
      message: `grupo gIBSCBS informado, embora a nota declare ${describeModality(modality)}. A NT 2026.005 (item 2.3) manda não informá-lo nesse caso, mas não prevê rejeição.${missing.findings.length > 0 ? " É o mesmo problema do erro de gTribSN ausente neste item, e não uma segunda divergência." : ""} O conteúdo do grupo não foi conferido e não entra no impacto em reais.`,
      action: NOTICE_ACTIONS.unexpectedRegularGroup,
    });
  }
  details.push(...evaluateActivityCode(modality, item.simplesActivityCode ?? null));

  return {
    findings: missing.findings,
    notices: [
      ...missing.notices,
      ...details.map((detail) => toNotice(itemNumber, detail)),
      ...revenueType,
    ],
  };
}

function buildUncertainDateNotice(document: ParsedNfeDocumentMeta): NoticeDetail {
  return {
    id: "CR001.simplesUncertainDates",
    group: "dhEmi",
    message: `Grupos do Simples Nacional não conferidos: ${describeDateConflict(document)}.`,
    action: NOTICE_ACTIONS.simplesDateConflict,
  };
}

/** Por que as datas da nota não permitem dizer se a obrigação do Simples já valia. */
export function describeDateConflict(document: ParsedNfeDocumentMeta): string {
  const issuedAt = toCalendarDate(document.issuedAt);
  const dates = [
    ...(issuedAt === null ? [] : [{ label: "emissão (dhEmi)", date: issuedAt }]),
    ...listOperationDates(document),
  ].map(({ label, date }) => `${label} em ${formatIsoDateBr(date)}`);
  const start =
    getSimplesModality(document) === "hybrid"
      ? "a partir de quando a exigência é certa para o optante com regime regular de IBS e CBS"
      : "início da obrigação da NF-e do Simples Nacional";
  return `as datas da nota ficam em lados diferentes de 01/03/2027, ${start}: ${dates.join("; ")}. A obrigação conta pelo fato gerador (Ato Conjunto RFB/CGIBS nº 4/2026, art. 1º, caput e § 1º), e o XML não permite fechar com segurança a data aplicável`;
}

const HYBRID_BASE: NoticeDetail = {
  id: "CR001.hybridBase",
  group: "vBC",
  message:
    "Base de cálculo e opção pelo regime regular não conferidas: a nota declara Simples Nacional com regime regular de IBS e CBS (tpRegimeIBSCBS 1). Não há orientação oficial sobre o efeito, na base, do ICMS pago dentro do Simples, e a opção não é consultada no cadastro.",
  action: NOTICE_ACTIONS.hybridBase,
};

const INCONSISTENT_REGIME: NoticeDetail = {
  id: "CR001.inconsistentRegime",
  group: "tpRegimeIBSCBS",
  message:
    "Grupos do Simples Nacional não conferidos: o tipo de regime (tpRegimeIBSCBS) não combina com o CRT declarado na nota ou está fora da lista oficial. Pela NT 2026.005 (item 2.1), 1 vale só com CRT 1 ou 2, e 2, 3 e 4, só com CRT 3. Não há rejeição prevista.",
  action: NOTICE_ACTIONS.inconsistentRegime,
};

const NOT_ORDINARY_SUPPLY: NoticeDetail = {
  id: "CR001.simplesSourceInvoice",
  group: "gTribSN",
  message:
    "Grupos do Simples Nacional não conferidos contra o regime do emitente: a tabela da NT 2026.005 (item 2.3) trata do fornecimento em nota normal. Devolução e retorno por recusa espelham a nota de origem (item 2.4), e nota complementar, de crédito ou de débito, ou sem finalidade válida, não tem regra própria nela.",
  action: NOTICE_ACTIONS.simplesSourceInvoice,
};

/** Avisos do Simples Nacional que valem para a nota inteira. */
export function evaluateSimplesDocument(nfe: ParsedNfe): readonly AuditNotice[] {
  const { document, items } = nfe;
  // Sem o grupo IBSCBS, a CR001 já diz, em cada item, se ele é exigido.
  if (!items.some(({ ibsCbs }) => ibsCbs !== null)) {
    return [];
  }
  const modality = getSimplesModality(document);
  const period = getSimplesPeriod(document);
  const hasSimplesFields = items.some(
    ({ ibsCbs, simplesActivityCode }) =>
      (simplesActivityCode ?? null) !== null || ibsCbs?.specialGroups.includes("gTribSN") === true,
  );
  const isOutsideSimples = ["mei", "regular", "unknown"].includes(modality);
  const isFrom2027 = !["noDate", "before2027"].includes(period);

  const details: NoticeDetail[] = [];
  if (period === "uncertain" && (!isOutsideSimples || hasSimplesFields)) {
    details.push(buildUncertainDateNotice(document));
  }
  if (period === "inForce" && modality === "inconsistent") {
    details.push(INCONSISTENT_REGIME);
  }
  if (
    period === "inForce" &&
    !isOrdinarySupply(document) &&
    EXPECTED_SIMPLES_TAXES[modality] !== undefined
  ) {
    details.push(NOT_ORDINARY_SUPPLY);
  }
  if (isFrom2027 && modality === "hybrid") {
    details.push(HYBRID_BASE);
  }
  return details.map((detail) => toNotice(null, detail));
}
