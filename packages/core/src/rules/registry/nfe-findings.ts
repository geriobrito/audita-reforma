import type { RuleCode } from "../../types.js";
import type { NtRuleId } from "./nt-rules.js";
import type { PeriodId } from "./periods.js";
import { REGIMES, agreed, from, gap, general, nt } from "./refs.js";
import type { FindingEntry } from "./types.js";
import type { EntryPeriodId } from "./windows.js";

type Finding = FindingEntry<EntryPeriodId>;

/** Erro, salvo quando a entrada diz que é aviso. Só o valor do imposto do item soma no impacto. */
const finding = (
  entry: Omit<Finding, "document" | "outcome" | "impact" | "calculation"> &
    Partial<Pick<Finding, "outcome" | "impact" | "calculation">>,
): Finding => ({
  document: "NF-e",
  outcome: "error",
  impact: "notSummed",
  calculation: null,
  ...entry,
});

/** Dever geral de emitir o documento com a forma e o conteúdo oficiais. */
const DOCUMENT_DUTY = general("lc214", "art. 60, caput, §§ 3º e 6º");
const CODE_DUTY = general("lc214", "art. 341-G, IV e XIII");

/** Produção das regras da NT que, sozinhas, sustentam a condição. */
type NtProduction = "ntGeneral" | "ntFebruary2026";

/**
 * A condição aparece em qualquer data, mas só é erro desde 01/01/2026, quando o grupo passa a ter valor
 * jurídico, ou desde a produção da regra, se for posterior (decisão G4).
 */
const sinceProduction = (production: NtProduction) =>
  ({
    validity: { decidedBy: "dhEmi", official: [production], applied: "always" },
    errorSince: production === "ntFebruary2026" ? production : "lawEffective",
    decisions: ["G4"],
  }) as const;

interface GroupEntry {
  readonly group: string;
  readonly parent?: "IBSCBS" | "IBSCBS.gIBSCBS";
  /** Código do item que decide, com a tabela que traz o indicador. */
  readonly source: "CST" | "cClassTrib";
  readonly rule: NtRuleId;
  readonly production: NtProduction;
}

const tableOf = (source: GroupEntry["source"], group: string) =>
  from(source === "CST" ? "cstTable" : "classTribTable", `indicador de ${group}`);

const missingGroup = ({ group, parent = "IBSCBS", source, rule, production }: GroupEntry) =>
  finding({
    title: `${group} ausente, embora o ${source} o exija`,
    regimes: REGIMES.taxed,
    requiredContext: [source],
    sources: [nt(rule), tableOf(source, group), DOCUMENT_DUTY],
    ...sinceProduction(production),
    fields: [`${parent}.${group}`],
    action: "missingGroup",
  });

const undueGroup = ({ group, parent = "IBSCBS", source, rule, production }: GroupEntry) =>
  finding({
    title: `${group} informado, embora o ${source} não o admita`,
    regimes: REGIMES.taxed,
    requiredContext: [source],
    sources: [nt(rule), tableOf(source, group), DOCUMENT_DUTY],
    ...sinceProduction(production),
    fields: [`${parent}.${group}`],
    ...(group === "gIBSCBS" ? {} : { relatedTo: ["NFE.specialGroup"] }),
    action: "undueGroup",
  });

/** CR001: presença do IBSCBS e dos subgrupos. */
const CR001_FINDINGS = {
  "CR001.missingIbsCbs": finding({
    title: "IBSCBS ausente em item do regime regular",
    regimes: REGIMES.regular,
    requiredContext: ["CRT", "finNFe", "dhEmi", "CFOP", "cProdANP"],
    sources: [
      from("jointAct4", "art. 1º, I (e § 4º, para quem não é contribuinte do ICMS)"),
      from("decree12955", "art. 115, § 3º (ressalva da pessoa física com CNPJ, na CBS)"),
      from("cgibs13", "nova redação do art. 617, IV, da Resolução nº 6 (a mesma ressalva, no IBS)"),
      nt("UB12-10"),
      DOCUMENT_DUTY,
    ],
    validity: agreed(["nfeObligation"]),
    fields: ["IBSCBS"],
    action: "missingIbsCbs",
    decisions: ["E5"],
  }),
  "CR001.missingIbsCbsSimples": finding({
    title: "IBSCBS ausente em item do optante pelo Simples Nacional",
    regimes: REGIMES.simples,
    requiredContext: ["CRT", "finNFe", "dhEmi", "dhSaiEnt ou dPrevEntrega", "CFOP", "cProdANP"],
    sources: [
      from("jointAct4", "art. 1º, § 1º (e I, para quem optou pelo regime regular)"),
      from("jointAct27", "nova redação do art. 1º, § 1º, do Ato nº 4"),
      nt("UB12-10"),
      DOCUMENT_DUTY,
    ],
    validity: agreed(["simplesObligation"], "simplesDates"),
    fields: ["IBSCBS"],
    action: "missingIbsCbs",
  }),
  "CR001.undueIbsCbs": finding({
    title: "IBSCBS informado em NF-e de ajuste",
    outcome: "warning",
    regimes: REGIMES.all,
    requiredContext: ["finNFe", "dhEmi"],
    sources: [nt("UB12-05"), DOCUMENT_DUTY],
    validity: {
      decidedBy: "dhEmi",
      official: {
        unknown:
          'a NT 2025.002 se contradiz: o cronograma prevê produção em 26/04/2027, e a regra diz "implementação futura para produção"',
      },
      applied: ["adjustmentBan"],
    },
    fields: ["IBSCBS"],
    decisions: ["G1"],
    action: "undueIbsCbs",
  }),
  "CR001.missing.gTribSN": finding({
    title: "gTribSN ausente em operação tributada do optante sem regime regular",
    regimes: REGIMES.simples,
    requiredContext: ["CRT", "tpRegimeIBSCBS", "finNFe", "CST", "dhEmi"],
    sources: [
      from("jointAct4", "art. 1º, § 1º"),
      from("cgsn140", "art. 59, § 4º"),
      from("lc123", "art. 23, § 2º"),
      from("nt2026005", "item 2.3, sem rejeição"),
    ],
    validity: agreed(["simplesObligation"], "simplesDates"),
    fields: ["IBSCBS.gTribSN"],
    relatedTo: ["CR001.unexpectedRegularGroup"],
    action: "missingSimplesGroup",
  }),

  "CR001.missing.gIBSCBS": finding({
    title: "gIBSCBS ausente, embora o CST exija tributação",
    regimes: REGIMES.taxed,
    requiredContext: ["CST", "CRT", "tpRegimeIBSCBS", "finNFe", "dhEmi"],
    sources: [nt("UB13-30"), tableOf("CST", "gIBSCBS"), DOCUMENT_DUTY],
    validity: agreed(["lawEffective"]),
    fields: ["IBSCBS.gIBSCBS"],
    action: "missingGroup",
  }),
  "CR001.missing.gIBSCBSMono": finding({
    title: "gIBSCBSMono ausente, embora o CST exija tributação monofásica",
    regimes: REGIMES.taxed,
    requiredContext: ["CST", "CRT", "finNFe", "dhEmi"],
    sources: [
      from("jointAct4", "art. 1º, § 2º"),
      nt("UB13-40"),
      tableOf("CST", "gIBSCBSMono"),
      from("stfAgreement", "cláusulas 1.2 a 1.6 e 2.2"),
    ],
    validity: {
      decidedBy: "dhEmi",
      official: ["monophasicObligation"],
      applied: ["afterPostponement"],
    },
    fields: ["IBSCBS.gIBSCBSMono"],
    decisions: ["G7"],
    action: "missingGroup",
  }),
  "CR001.missing.gTransfCred": missingGroup({
    group: "gTransfCred",
    source: "CST",
    rule: "UB13-45",
    production: "ntGeneral",
  }),
  "CR001.missing.gAjusteCompet": missingGroup({
    group: "gAjusteCompet",
    source: "CST",
    rule: "UB112-20",
    production: "ntFebruary2026",
  }),
  "CR001.missing.gCredPresIBSZFM": missingGroup({
    group: "gCredPresIBSZFM",
    source: "CST",
    rule: "UB131-30",
    production: "ntFebruary2026",
  }),
  "CR001.missing.gTribRegular": missingGroup({
    group: "gTribRegular",
    parent: "IBSCBS.gIBSCBS",
    source: "cClassTrib",
    rule: "UB68-10",
    production: "ntGeneral",
  }),
  "CR001.missing.gEstornoCred": missingGroup({
    group: "gEstornoCred",
    source: "cClassTrib",
    rule: "UB116-20",
    production: "ntFebruary2026",
  }),

  "CR001.undue.gIBSCBS": undueGroup({
    group: "gIBSCBS",
    source: "CST",
    rule: "UB13-20",
    production: "ntGeneral",
  }),
  "CR001.undue.gIBSCBSMono": undueGroup({
    group: "gIBSCBSMono",
    source: "CST",
    rule: "UB13-39",
    production: "ntGeneral",
  }),
  "CR001.undue.gTransfCred": undueGroup({
    group: "gTransfCred",
    source: "CST",
    rule: "UB13-44",
    production: "ntGeneral",
  }),
  "CR001.undue.gAjusteCompet": undueGroup({
    group: "gAjusteCompet",
    source: "CST",
    rule: "UB112-10",
    production: "ntFebruary2026",
  }),
  "CR001.undue.gCredPresIBSZFM": undueGroup({
    group: "gCredPresIBSZFM",
    source: "CST",
    rule: "UB131-20",
    production: "ntFebruary2026",
  }),
  "CR001.undue.gTribRegular": undueGroup({
    group: "gTribRegular",
    parent: "IBSCBS.gIBSCBS",
    source: "cClassTrib",
    rule: "UB68-11",
    production: "ntGeneral",
  }),
  "CR001.undue.gEstornoCred": undueGroup({
    group: "gEstornoCred",
    source: "cClassTrib",
    rule: "UB116-10",
    production: "ntFebruary2026",
  }),

  "CR001.missing.gTribCompraGov": finding({
    title: "gTribCompraGov ausente em nota de compra governamental",
    regimes: REGIMES.taxed,
    requiredContext: ["CST", "gCompraGov"],
    sources: [nt("UB82a-10"), DOCUMENT_DUTY],
    ...sinceProduction("ntGeneral"),
    fields: ["IBSCBS.gIBSCBS.gTribCompraGov"],
    action: "missingGovGroup",
  }),
  "CR001.undue.gTribCompraGov": finding({
    title: "gTribCompraGov informado sem indicação de compra governamental",
    regimes: REGIMES.taxed,
    requiredContext: ["gCompraGov"],
    sources: [nt("UB82a-30"), DOCUMENT_DUTY],
    ...sinceProduction("ntGeneral"),
    fields: ["IBSCBS.gIBSCBS.gTribCompraGov"],
    relatedTo: ["NFE.specialGroup"],
    action: "undueGovGroup",
  }),
} as const;

const NO_CODE_REJECTION = gap(
  "nenhuma regra de rejeição própria foi identificada para código ausente ou vencido",
);
/** Código ausente ou fora de vigência: a fonte exige o código, sem rejeição própria (decisão G6). */
const withoutOwnRejection = {
  validity: {
    decidedBy: "dhEmi",
    official: {
      unknown:
        "a exigência não tem regra de validação própria, e portanto não tem data de produção",
    },
    applied: "always",
  },
  decisions: ["G6"],
} as const;
/** Código ausente: sem rejeição própria, é erro desde que o grupo passa a ter valor jurídico (decisões G4 e G6). */
const missingCode = {
  ...withoutOwnRejection,
  errorSince: "lawEffective",
  decisions: ["G4", "G6"],
} as const;

/** CR002 e CR003: CST e cClassTrib contra as tabelas oficiais. */
const CODE_FINDINGS = {
  "CR002.missing": finding({
    title: "CST ausente dentro do IBSCBS",
    regimes: REGIMES.taxed,
    requiredContext: [],
    sources: [
      from("nfeSchema", "campo CST do IBSCBS"),
      DOCUMENT_DUTY,
      CODE_DUTY,
      NO_CODE_REJECTION,
    ],
    ...missingCode,
    fields: ["IBSCBS.CST"],
    relatedTo: ["CR003.missing"],
    action: "chooseCst",
  }),
  "CR002.unknown": finding({
    title: "CST fora da tabela oficial",
    regimes: REGIMES.taxed,
    requiredContext: ["CST"],
    sources: [nt("UB13-10"), from("cstTable", "lista de códigos"), DOCUMENT_DUTY, CODE_DUTY],
    ...sinceProduction("ntGeneral"),
    fields: ["IBSCBS.CST"],
    relatedTo: ["CR003.unknown", "CR003.otherCst"],
    action: "chooseCst",
  }),
  "CR002.expired": finding({
    title: "CST fora da vigência da tabela oficial na emissão",
    outcome: "warning",
    regimes: REGIMES.taxed,
    requiredContext: ["CST", "dhEmi"],
    sources: [from("cstTable", "vigência do código"), DOCUMENT_DUTY, CODE_DUTY, NO_CODE_REJECTION],
    ...withoutOwnRejection,
    fields: ["IBSCBS.CST"],
    action: "outOfValidity",
  }),
  "CR003.missing": finding({
    title: "cClassTrib ausente dentro do IBSCBS",
    regimes: REGIMES.taxed,
    requiredContext: [],
    sources: [
      from("nfeSchema", "campo cClassTrib do IBSCBS"),
      DOCUMENT_DUTY,
      CODE_DUTY,
      NO_CODE_REJECTION,
    ],
    ...missingCode,
    fields: ["IBSCBS.cClassTrib"],
    relatedTo: ["CR002.missing"],
    action: "chooseClassTrib",
  }),
  "CR003.unknown": finding({
    title: "cClassTrib fora da tabela oficial",
    regimes: REGIMES.taxed,
    requiredContext: ["cClassTrib"],
    sources: [nt("UB14-10"), from("classTribTable", "lista de códigos"), DOCUMENT_DUTY, CODE_DUTY],
    ...sinceProduction("ntGeneral"),
    fields: ["IBSCBS.cClassTrib"],
    relatedTo: ["CR002.unknown"],
    action: "chooseClassTrib",
  }),
  "CR003.otherCst": finding({
    title: "cClassTrib de outro CST",
    regimes: REGIMES.taxed,
    requiredContext: ["CST", "cClassTrib"],
    sources: [
      nt("UB14-20"),
      from("classTribTable", "CST de cada código"),
      DOCUMENT_DUTY,
      CODE_DUTY,
    ],
    ...sinceProduction("ntGeneral"),
    fields: ["IBSCBS.cClassTrib"],
    relatedTo: ["CR002.unknown"],
    action: "resolveCodeMismatch",
  }),
  "CR003.notInNfe": finding({
    title: "cClassTrib que a tabela não admite na NF-e",
    regimes: REGIMES.taxed,
    requiredContext: ["cClassTrib"],
    sources: [
      nt("UB14-25"),
      from("classTribTable", "indicador de uso na NF-e"),
      DOCUMENT_DUTY,
      CODE_DUTY,
    ],
    ...sinceProduction("ntGeneral"),
    fields: ["IBSCBS.cClassTrib"],
    action: "classTribNotInNfe",
  }),
  "CR003.expired": finding({
    title: "cClassTrib fora da vigência da tabela oficial na emissão",
    outcome: "warning",
    regimes: REGIMES.taxed,
    requiredContext: ["cClassTrib", "dhEmi"],
    sources: [
      from("classTribTable", "vigência do código"),
      DOCUMENT_DUTY,
      CODE_DUTY,
      NO_CODE_REJECTION,
    ],
    ...withoutOwnRejection,
    fields: ["IBSCBS.cClassTrib"],
    action: "outOfValidity",
  }),
} as const;

/** O que se confere em cada tributo do item. */
export type SliceCondition =
  | "missingReduction"
  | "undueReduction"
  | "wrongReduction"
  | "wrongEffectiveRate"
  | "missingDeferral"
  | "undueDeferral"
  | "wrongDeferral"
  | "refund"
  | "value";

interface SliceRules {
  readonly rate: "pCBS" | "pIBSUF" | "pIBSMun";
  readonly value: "vCBS" | "vIBSUF" | "vIBSMun";
  readonly baseReduction: "vRedBCCBS" | "vRedBCIBS";
  readonly rules: Readonly<Record<SliceCondition, NtRuleId>>;
  /** Produção da proibição de gDevTrib. */
  readonly refundBan: PeriodId;
}

/** Entradas de um tributo do item: as três parcelas têm as mesmas condições. */
function sliceFindings<Code extends "CR004" | "CR005", Slice extends "gCBS" | "gIBSUF" | "gIBSMun">(
  code: Code,
  slice: Slice,
  { rate, value, baseReduction, rules, refundBan }: SliceRules,
) {
  const field = (name: string) => [`IBSCBS.gIBSCBS.${slice}.${name}`] as const;
  const id = (condition: SliceCondition) => `${code}.${slice}.${condition}`;
  const common = { regimes: REGIMES.taxed, ...sinceProduction("ntGeneral") };
  const entries: Readonly<Record<SliceCondition, Finding>> = {
    missingReduction: finding({
      ...common,
      title: `gRed ausente em ${slice}, exigido pelo CST ou pela compra governamental`,
      requiredContext: ["CST", "gCompraGov"],
      sources: [nt(rules.missingReduction), from("cstTable", "indicador de gRed"), DOCUMENT_DUTY],
      fields: field("gRed"),
      relatedTo: [id("value")],
      action: "missingReduction",
    }),
    undueReduction: finding({
      ...common,
      title: `gRed informado em ${slice} com CST que não admite redução`,
      requiredContext: ["CST", "gCompraGov"],
      sources: [nt(rules.undueReduction), from("cstTable", "indicador de gRed"), DOCUMENT_DUTY],
      fields: field("gRed"),
      relatedTo: [id("value")],
      action: "undueReduction",
    }),
    wrongReduction: finding({
      ...common,
      title: `pRedAliq de ${slice} diferente do previsto para o cClassTrib`,
      requiredContext: ["CST", "cClassTrib"],
      sources: [
        nt(rules.wrongReduction),
        from("classTribTable", "percentual de redução"),
        from("lc214", "art. 16, parágrafo único"),
      ],
      fields: field("gRed.pRedAliq"),
      calculation: { formula: "pRedAliq = redução da tabela oficial", tolerance: "exato" },
      relatedTo: [id("value")],
      action: "wrongReduction",
    }),
    wrongEffectiveRate: finding({
      ...common,
      title: `pAliqEfet de ${slice} diferente da recalculada`,
      requiredContext: [rate, "pRedAliq", "gCompraGov"],
      sources: [nt(rules.wrongEffectiveRate), from("lc214", "art. 16, parágrafo único")],
      fields: field("gRed.pAliqEfet"),
      calculation: {
        formula: `pAliqEfet = ${rate} × (1 − pRedAliq) × (1 − pRedutor, se houver)`,
        tolerance: "exato",
      },
      relatedTo: [id("value")],
      action: "wrongEffectiveRate",
    }),
    missingDeferral: finding({
      ...common,
      title: `gDif ausente em ${slice}, exigido pelo CST`,
      requiredContext: ["CST"],
      sources: [nt(rules.missingDeferral), from("cstTable", "indicador de gDif"), DOCUMENT_DUTY],
      fields: field("gDif"),
      action: "missingDeferral",
    }),
    undueDeferral: finding({
      ...common,
      title: `gDif informado em ${slice} com CST que não admite diferimento`,
      requiredContext: ["CST"],
      sources: [nt(rules.undueDeferral), from("cstTable", "indicador de gDif"), DOCUMENT_DUTY],
      fields: field("gDif"),
      relatedTo: [id("value")],
      action: "undueDeferral",
    }),
    wrongDeferral: finding({
      ...common,
      title: `vDif de ${slice} diferente do recalculado`,
      requiredContext: ["vBC", rate, "pDif"],
      sources: [nt(rules.wrongDeferral), DOCUMENT_DUTY],
      fields: field("gDif.vDif"),
      calculation: {
        formula: `vDif = vBC × (${rate} ou pAliqEfet) × pDif`,
        tolerance: "R$ 0,01",
      },
      relatedTo: [id("value")],
      action: "wrongDeferral",
    }),
    refund: finding({
      title: `gDevTrib informado em ${slice} depois da proibição`,
      regimes: REGIMES.taxed,
      requiredContext: ["dhEmi"],
      sources: [nt(rules.refund), DOCUMENT_DUTY],
      validity: agreed([refundBan]),
      fields: field("gDevTrib"),
      relatedTo: [id("value")],
      action: "prohibitedRefund",
    }),
    value: finding({
      ...common,
      title: `${value} diferente do recalculado`,
      requiredContext: ["vBC", rate, "CST", "cClassTrib"],
      sources: [nt(rules.value), general("lc214", "art. 60, § 1º")],
      fields: field(value),
      calculation: {
        formula: `${value} = (vBC − ${baseReduction}) × alíquota com as reduções oficiais − diferimento − devolução`,
        tolerance: "R$ 0,01",
      },
      impact: "summed",
      action: "wrongTaxValue",
    }),
  };
  // O TypeScript não deriva as chaves montadas por Object.fromEntries.
  return Object.fromEntries(
    Object.entries(entries).map(([condition, entry]) => [id(condition as SliceCondition), entry]),
  ) as { readonly [Condition in SliceCondition as `${Code}.${Slice}.${Condition}`]: Finding };
}

/** CR004 e CR005: tributos do item. */
const TAX_FINDINGS = {
  ...sliceFindings("CR004", "gCBS", {
    rate: "pCBS",
    value: "vCBS",
    baseReduction: "vRedBCCBS",
    rules: {
      missingReduction: "UB64-20",
      undueReduction: "UB64-10",
      wrongReduction: "UB65-10",
      wrongEffectiveRate: "UB66-10",
      missingDeferral: "UB59-10",
      undueDeferral: "UB59-20",
      wrongDeferral: "UB61-10",
      refund: "UB62-10",
      value: "UB67-10",
    },
    refundBan: "cbsRefundBan",
  }),
  ...sliceFindings("CR005", "gIBSUF", {
    rate: "pIBSUF",
    value: "vIBSUF",
    baseReduction: "vRedBCIBS",
    rules: {
      missingReduction: "UB26-20",
      undueReduction: "UB26-10",
      wrongReduction: "UB27-10",
      wrongEffectiveRate: "UB28-10",
      missingDeferral: "UB22-20",
      undueDeferral: "UB22-10",
      wrongDeferral: "UB23-10",
      refund: "UB24-10",
      value: "UB35-10",
    },
    refundBan: "ntAugust2026",
  }),
  ...sliceFindings("CR005", "gIBSMun", {
    rate: "pIBSMun",
    value: "vIBSMun",
    baseReduction: "vRedBCIBS",
    rules: {
      missingReduction: "UB45-20",
      undueReduction: "UB45-10",
      wrongReduction: "UB46-10",
      wrongEffectiveRate: "UB47-10",
      missingDeferral: "UB40-10",
      undueDeferral: "UB40-20",
      wrongDeferral: "UB42-10",
      refund: "UB43-10",
      value: "UB54-10",
    },
    refundBan: "ntAugust2026",
  }),
  "CR005.vIBS": finding({
    title: "vIBS diferente da soma das parcelas declaradas",
    regimes: REGIMES.taxed,
    requiredContext: ["vIBSUF", "vIBSMun", "cCredPres"],
    sources: [nt("UB54a-10"), from("credPresTable", "indDeduzCredPres")],
    ...sinceProduction("ntGeneral"),
    fields: ["IBSCBS.gIBSCBS.vIBS"],
    calculation: {
      formula: "vIBS = vIBSUF + vIBSMun − vCredPres, se a tabela manda deduzir",
      tolerance: "exato",
    },
    impact: "summed",
    relatedTo: ["CR005.unknownPresumedCredit"],
    action: "wrongIbsTotal",
  }),
} as const;

type TotalSource =
  | { readonly rule: NtRuleId; readonly production: NtProduction }
  | {
      readonly layoutField: string;
      readonly reason: string;
      readonly decision: "G2" | "G3";
    };

/** Total conferido contra a soma exata dos itens. Sem regra de validação, a diferença é só aviso. */
function totalFinding<Field extends string>(tag: Field, item: string, source: TotalSource) {
  const entry = finding({
    title: `Total ${tag} diferente da soma dos itens`,
    regimes: REGIMES.taxed,
    requiredContext: [item],
    ...("rule" in source
      ? {
          sources: [nt(source.rule), DOCUMENT_DUTY] as const,
          ...sinceProduction(source.production),
          action: "wrongTotal" as const,
        }
      : {
          outcome: "warning" as const,
          sources: [
            from("nt2025002", `leiaute, campo ${source.layoutField}`),
            DOCUMENT_DUTY,
            gap(source.reason),
          ] as const,
          validity: {
            decidedBy: "dhEmi" as const,
            official: { unknown: source.reason },
            applied: "always" as const,
          },
          decisions: [source.decision],
          action: "uncheckedTotal" as const,
        }),
    fields: [`IBSCBSTot.${tag}`],
    calculation: { formula: `${tag} = soma de ${item} dos itens`, tolerance: "exato" },
  });
  return { [`CR006.IBSCBSTot.${tag}`]: entry } as {
    readonly [Id in `CR006.IBSCBSTot.${Field}`]: Finding;
  };
}

const NO_SUSPENDED_REJECTION =
  "não há regra de validação que compare este total com a soma dos itens";
const simplesTotalValidity = agreed(["simplesFields"]);

/** CR006: totais da nota. */
const TOTAL_FINDINGS = {
  "CR006.missingTotals": finding({
    title: "IBSCBSTot ausente em nota com IBSCBS no item",
    regimes: REGIMES.taxed,
    requiredContext: ["IBSCBS"],
    sources: [nt("W34-20"), DOCUMENT_DUTY],
    ...sinceProduction("ntGeneral"),
    fields: ["IBSCBSTot"],
    action: "missingTotals",
  }),
  ...totalFinding("vBCIBSCBS", "vBC", {
    layoutField: "W35",
    reason: "a NT 2025.002 v1.60 removeu a regra W35-10 e tornou o campo facultativo",
    decision: "G2",
  }),
  ...totalFinding("gIBS.gIBSUF.vDif", "gIBSUF.gDif.vDif", {
    rule: "W38-10",
    production: "ntGeneral",
  }),
  ...totalFinding("gIBS.gIBSUF.vDevTrib", "gIBSUF.gDevTrib.vDevTrib", {
    rule: "W39-10",
    production: "ntGeneral",
  }),
  ...totalFinding("gIBS.gIBSUF.vIBSUF", "vIBSUF", { rule: "W41-10", production: "ntGeneral" }),
  ...totalFinding("gIBS.gIBSMun.vDif", "gIBSMun.gDif.vDif", {
    rule: "W43-10",
    production: "ntGeneral",
  }),
  ...totalFinding("gIBS.gIBSMun.vDevTrib", "gIBSMun.gDevTrib.vDevTrib", {
    rule: "W44-10",
    production: "ntGeneral",
  }),
  ...totalFinding("gIBS.gIBSMun.vIBSMun", "vIBSMun", { rule: "W46-10", production: "ntGeneral" }),
  ...totalFinding("gIBS.vIBS", "vIBS", { rule: "W47-10", production: "ntGeneral" }),
  ...totalFinding("gIBS.vCredPres", "gIBSCredPres.vCredPres", {
    rule: "W48-10",
    production: "ntGeneral",
  }),
  ...totalFinding("gIBS.vCredPresCondSus", "gIBSCredPres.vCredPresCondSus", {
    layoutField: "W49",
    reason: NO_SUSPENDED_REJECTION,
    decision: "G3",
  }),
  ...totalFinding("gCBS.vDif", "gCBS.gDif.vDif", { rule: "W53-10", production: "ntGeneral" }),
  ...totalFinding("gCBS.vDevTrib", "gCBS.gDevTrib.vDevTrib", {
    rule: "W54-10",
    production: "ntGeneral",
  }),
  ...totalFinding("gCBS.vCBS", "vCBS", { rule: "W56-10", production: "ntGeneral" }),
  ...totalFinding("gCBS.vCredPres", "gCBSCredPres.vCredPres", {
    rule: "W56a-10",
    production: "ntGeneral",
  }),
  ...totalFinding("gCBS.vCredPresCondSus", "gCBSCredPres.vCredPresCondSus", {
    layoutField: "W56b",
    reason: NO_SUSPENDED_REJECTION,
    decision: "G3",
  }),
  ...totalFinding("gEstornoCred.vIBSEstCred", "gEstornoCred.vIBSEstCred", {
    rule: "W59f-10",
    production: "ntFebruary2026",
  }),
  ...totalFinding("gEstornoCred.vCBSEstCred", "gEstornoCred.vCBSEstCred", {
    rule: "W59g-10",
    production: "ntFebruary2026",
  }),

  "CR006.missingSimplesTotal": finding({
    title: "gTribSN ausente no total, com gTribSN nos itens",
    regimes: REGIMES.taxed,
    requiredContext: ["dhEmi", "finNFe", "gTribSN"],
    sources: [nt("W59h-10"), DOCUMENT_DUTY],
    validity: simplesTotalValidity,
    fields: ["IBSCBSTot.gTribSN"],
    action: "missingSimplesTotal",
  }),
  "CR006.undueSimplesTotal": finding({
    title: "gTribSN informado no total, sem gTribSN nos itens",
    regimes: REGIMES.taxed,
    requiredContext: ["dhEmi", "finNFe", "gTribSN"],
    sources: [nt("W59h-20"), DOCUMENT_DUTY],
    validity: simplesTotalValidity,
    fields: ["IBSCBSTot.gTribSN"],
    relatedTo: ["CR001.missing.gTribSN"],
    action: "undueSimplesTotal",
  }),
  "CR006.IBSCBSTot.gTribSN.vIBSSN": finding({
    title: "Total do IBS no Simples diferente da soma dos itens",
    regimes: REGIMES.taxed,
    requiredContext: ["dhEmi", "gTribSN"],
    sources: [nt("W59i-10"), DOCUMENT_DUTY],
    validity: simplesTotalValidity,
    fields: ["IBSCBSTot.gTribSN.vIBSSN"],
    calculation: { formula: "vIBSSN = soma de vIBSSN dos itens", tolerance: "exato" },
    action: "wrongTotal",
  }),
  "CR006.IBSCBSTot.gTribSN.vCBSSN": finding({
    title: "Total da CBS no Simples diferente da soma dos itens",
    regimes: REGIMES.taxed,
    requiredContext: ["dhEmi", "gTribSN"],
    sources: [nt("W59j-10"), DOCUMENT_DUTY],
    validity: simplesTotalValidity,
    fields: ["IBSCBSTot.gTribSN.vCBSSN"],
    calculation: { formula: "vCBSSN = soma de vCBSSN dos itens", tolerance: "exato" },
    action: "wrongTotal",
  }),
} as const;

const RATE_CONTEXT = ["dhEmi", "cClassTrib", "finNFe", "tpAmb"] as const;
const rateField = (slice: string, tag: string) => [`IBSCBS.gIBSCBS.${slice}.${tag}`] as const;

/** CR007: alíquota nominal com número na lei ou na tabela oficial. */
const RATE_FINDINGS = {
  "CR007.pIBSUF": finding({
    title: "Alíquota estadual do IBS diferente da de 2026",
    regimes: REGIMES.taxed,
    requiredContext: RATE_CONTEXT,
    sources: [from("lc214", "art. 343"), nt("UB18-10")],
    validity: agreed(["testYear"]),
    fields: rateField("gIBSUF", "pIBSUF"),
    calculation: { formula: "pIBSUF = 0,1%, ou a de 2027 (0,05%)", tolerance: "exato" },
    action: "wrongNominalRate",
  }),
  "CR007.pIBSMun": finding({
    title: "Alíquota municipal do IBS diferente da de 2026",
    regimes: REGIMES.taxed,
    requiredContext: RATE_CONTEXT,
    sources: [from("lc214", "art. 343"), nt("UB37-10")],
    validity: agreed(["testYear"]),
    fields: rateField("gIBSMun", "pIBSMun"),
    calculation: { formula: "pIBSMun = 0%, ou a de 2027 (0,05%)", tolerance: "exato" },
    action: "wrongNominalRate",
  }),
  "CR007.pCBS": finding({
    title: "Alíquota da CBS diferente da de 2026",
    regimes: REGIMES.taxed,
    requiredContext: RATE_CONTEXT,
    sources: [from("lc214", "art. 346"), from("cbsRateTable", "linha de 2026"), nt("UB56-10")],
    validity: agreed(["testYear"]),
    fields: rateField("gCBS", "pCBS"),
    calculation: { formula: "pCBS = 0,9%, ou a de 2027 (10,4%)", tolerance: "exato" },
    action: "wrongNominalRate",
  }),
  "CR007.pCBS2027": finding({
    title: "Alíquota da CBS diferente da de 2027",
    regimes: REGIMES.taxed,
    requiredContext: RATE_CONTEXT,
    sources: [
      from("lc214", "art. 347"),
      from("senate61", "art. 1º"),
      from("cbsRateTable", "linha de 2027"),
      nt("UB56-20"),
    ],
    validity: {
      decidedBy: "dhEmi",
      official: ["cbsTable2027"],
      applied: ["cbsRates2027"],
    },
    fields: rateField("gCBS", "pCBS"),
    calculation: {
      formula: "pCBS = alíquota de referência (10,5%) − 0,1 ponto percentual",
      tolerance: "exato",
    },
    decisions: ["G7"],
    action: "wrongNominalRate",
  }),
  "CR007.regularTaxation": finding({
    title: "Alíquota do item diferente de zero com tributação regular",
    regimes: REGIMES.taxed,
    requiredContext: RATE_CONTEXT,
    sources: [
      nt("UB18-10", "exceção 1"),
      nt("UB37-10", "exceção 1"),
      nt("UB56-10", "exceção 1"),
      from("classTribTable", "indicador de gTribRegular"),
    ],
    validity: agreed(["testYear"]),
    fields: [
      ...rateField("gIBSUF", "pIBSUF"),
      ...rateField("gIBSMun", "pIBSMun"),
      ...rateField("gCBS", "pCBS"),
    ],
    calculation: { formula: "alíquota do item = 0", tolerance: "exato" },
    relatedTo: ["CR007.regularTaxationRate"],
    action: "wrongNominalRate",
  }),
} as const;

/** Achados da NF-e: um id por condição, com a gravidade dela. */
export const NFE_FINDINGS = {
  ...CR001_FINDINGS,
  ...CODE_FINDINGS,
  ...TAX_FINDINGS,
  ...TOTAL_FINDINGS,
  ...RATE_FINDINGS,
} as const satisfies Readonly<Record<`${RuleCode}.${string}`, Finding>>;

export type NfeFindingId = keyof typeof NFE_FINDINGS;
