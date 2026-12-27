import type { RuleCode } from "../../types.js";
import { REGIMES, agreed, from, gap, general } from "./refs.js";
import type { FindingEntry, SourceRef } from "./types.js";
import type { EntryPeriodId } from "./windows.js";

type Finding = FindingEntry<EntryPeriodId>;

/** Só há achado em nota do regime regular. O impacto soma o valor de cada imposto e o total do IBS. */
const finding = (
  entry: Omit<Finding, "document" | "regimes" | "outcome" | "impact" | "calculation"> &
    Partial<Pick<Finding, "outcome" | "impact" | "calculation">>,
): Finding => ({
  document: "NFS-e",
  regimes: REGIMES.regular,
  outcome: "error",
  impact: "notSummed",
  calculation: null,
  ...entry,
});

/** Regra do Anexo I que rejeita a nota, nos dois leiautes. */
const annex = (rule: string, detail = ""): SourceRef => ({
  source: "nfseAnnexI",
  item: `regra ${rule}${detail === "" ? "" : `, ${detail}`}`,
  rejection: rule,
});

/** Dever geral de emitir o documento no padrão nacional. */
const DOCUMENT_DUTY = general("lc214", "arts. 60, §§ 1º, 3º e 6º, e 62");
const NO_CODE_REJECTION = gap(
  "nenhuma regra do Anexo I trata do CST em si nem do código ausente ou fora de vigência",
);

const PRODUCTION_UNKNOWN = {
  decidedBy: "dCompet",
  official: {
    unknown:
      "não foi localizada a data em que cada regra do Anexo I da NFS-e passou a rejeitar a nota",
  },
  applied: ["testYear"],
} as const;
const annexRule = { validity: PRODUCTION_UNKNOWN, decisions: ["G8"] } as const;
const withoutOwnRejection = { validity: PRODUCTION_UNKNOWN, decisions: ["G6", "G8"] } as const;

/** CR101 a CR103: presença do destaque e códigos. */
const CODE_FINDINGS = {
  "CR101.missingIbsCbs": finding({
    title: "Destaque de IBS e CBS ausente ou sem os valores",
    requiredContext: ["dCompet", "tpAmb", "cTribNac", "interm", "CNPJ do emitente"],
    sources: [
      from("jointAct4", 'art. 1º, III, "d"'),
      from("jointAct12", "arts. 26, I e II, e 208, quando o usuário confirma um desses casos"),
      annex("E0855", "só no leiaute 1.02"),
      from("nfseNotice0807", "a falta do grupo não gera rejeição em 2026"),
      from("nfseNotice1029", "a falta do grupo não gera rejeição"),
      general("lc214", "art. 60, caput, §§ 2º, 3º e 6º"),
      general("lc214", "art. 348, §§ 3º e 4º"),
    ],
    validity: {
      decidedBy: "dCompet",
      official: ["nfseListedServices"],
      applied: ["nfseCheckedObligation"],
    },
    fields: ["IBSCBS"],
    decisions: ["G5", "G8"],
    action: "missingIbsCbs",
  }),
  "CR102.missing": finding({
    title: "CST ausente no grupo de IBS e CBS",
    requiredContext: [],
    sources: [
      from("nfseSchema102", "campo CST de IBSCBS/valores/trib"),
      DOCUMENT_DUTY,
      NO_CODE_REJECTION,
    ],
    ...withoutOwnRejection,
    fields: ["IBSCBS.CST"],
    relatedTo: ["CR103.missing"],
    action: "chooseCst",
  }),
  "CR102.unknown": finding({
    title: "CST fora da tabela oficial",
    requiredContext: ["CST"],
    sources: [from("cstTable", "lista de códigos"), DOCUMENT_DUTY, NO_CODE_REJECTION],
    ...withoutOwnRejection,
    fields: ["IBSCBS.CST"],
    relatedTo: ["CR103.unknown", "CR103.otherCst"],
    action: "chooseCst",
  }),
  "CR102.expired": finding({
    title: "CST fora da vigência da tabela oficial na competência",
    outcome: "warning",
    requiredContext: ["CST", "dCompet"],
    sources: [from("cstTable", "vigência do código"), DOCUMENT_DUTY, NO_CODE_REJECTION],
    ...withoutOwnRejection,
    fields: ["IBSCBS.CST"],
    action: "outOfValidity",
  }),
  "CR103.missing": finding({
    title: "cClassTrib ausente no grupo de IBS e CBS",
    requiredContext: [],
    sources: [
      from("nfseSchema102", "campo cClassTrib de IBSCBS/valores/trib"),
      DOCUMENT_DUTY,
      NO_CODE_REJECTION,
    ],
    ...withoutOwnRejection,
    fields: ["IBSCBS.cClassTrib"],
    relatedTo: ["CR102.missing"],
    action: "chooseClassTrib",
  }),
  "CR103.unknown": finding({
    title: "cClassTrib fora da tabela oficial",
    requiredContext: ["cClassTrib"],
    sources: [annex("E0958"), from("classTribTable", "lista de códigos"), DOCUMENT_DUTY],
    ...annexRule,
    fields: ["IBSCBS.cClassTrib"],
    relatedTo: ["CR102.unknown"],
    action: "chooseClassTrib",
  }),
  "CR103.otherCst": finding({
    title: "cClassTrib de outro CST",
    requiredContext: ["CST", "cClassTrib"],
    sources: [annex("E0959"), from("classTribTable", "CST de cada código"), DOCUMENT_DUTY],
    ...annexRule,
    fields: ["IBSCBS.cClassTrib"],
    relatedTo: ["CR102.unknown"],
    action: "resolveCodeMismatch",
  }),
  "CR103.notInNfse": finding({
    title: "cClassTrib que a tabela não admite na NFS-e",
    requiredContext: ["cClassTrib"],
    sources: [annex("E0958"), from("classTribTable", "indicador de uso na NFS-e"), DOCUMENT_DUTY],
    ...annexRule,
    fields: ["IBSCBS.cClassTrib"],
    action: "classTribNotInNfse",
  }),
  "CR103.expired": finding({
    title: "cClassTrib fora da vigência da tabela oficial na competência",
    outcome: "warning",
    requiredContext: ["cClassTrib", "dCompet"],
    sources: [from("classTribTable", "vigência do código"), DOCUMENT_DUTY, NO_CODE_REJECTION],
    ...withoutOwnRejection,
    fields: ["IBSCBS.cClassTrib"],
    action: "outOfValidity",
  }),
} as const;

/** O que se confere em cada tributo da nota. */
export type NfseSliceCondition =
  "missingReduction" | "undueReduction" | "wrongReduction" | "wrongEffectiveRate" | "value";

interface NfseSliceTags {
  /** Caminho das alíquotas e do valor em infNFSe. */
  readonly ratesPath: string;
  readonly valuePath: string;
  readonly nominal: string;
  readonly reduction: string;
  readonly effective: string;
  readonly value: string;
  readonly rules: Readonly<Record<NfseSliceCondition, string>>;
  /** Artigo da LC 214 que fixa a alíquota de 2026. */
  readonly rateArticle: string;
}

/** Entradas de um tributo: as três parcelas têm as mesmas condições. */
function sliceFindings<Code extends "CR104" | "CR105", Slice extends "gCBS" | "gIBSUF" | "gIBSMun">(
  code: Code,
  slice: Slice,
  { ratesPath, valuePath, nominal, reduction, effective, value, rules, rateArticle }: NfseSliceTags,
) {
  const id = (condition: NfseSliceCondition) => `${code}.${slice}.${condition}`;
  const reductionField = [`${ratesPath}.${reduction}`] as const;
  const entries: Readonly<Record<NfseSliceCondition, Finding>> = {
    missingReduction: finding({
      title: `${reduction} ausente, embora o cClassTrib tenha redução`,
      requiredContext: ["CST", "cClassTrib"],
      sources: [
        annex(rules.missingReduction),
        from("classTribTable", "percentual de redução"),
        DOCUMENT_DUTY,
      ],
      ...annexRule,
      fields: reductionField,
      relatedTo: [id("value")],
      action: "wrongReduction",
    }),
    undueReduction: finding({
      title: `${reduction} informado com CST que não admite redução`,
      requiredContext: ["CST"],
      sources: [annex(rules.undueReduction), from("cstTable", "indicador de gRed"), DOCUMENT_DUTY],
      ...annexRule,
      fields: reductionField,
      relatedTo: [id("value")],
      action: "undueReduction",
    }),
    wrongReduction: finding({
      title: `${reduction} diferente do previsto para o cClassTrib`,
      requiredContext: ["CST", "cClassTrib"],
      sources: [
        annex(rules.wrongReduction),
        from("classTribTable", "percentual de redução"),
        from("lc214", "art. 16, parágrafo único"),
      ],
      ...annexRule,
      fields: reductionField,
      calculation: { formula: `${reduction} = redução da tabela oficial`, tolerance: "exato" },
      relatedTo: [id("value")],
      action: "wrongReduction",
    }),
    wrongEffectiveRate: finding({
      title: `${effective} diferente da recalculada`,
      requiredContext: [nominal, reduction],
      sources: [annex(rules.wrongEffectiveRate), from("lc214", "art. 16, parágrafo único")],
      ...annexRule,
      fields: [`${ratesPath}.${effective}`],
      calculation: {
        formula: `${effective} = ${nominal} × (1 − ${reduction})`,
        tolerance: "0,005 ponto percentual, porque o leiaute guarda duas casas",
      },
      relatedTo: [id("value")],
      action: "wrongEffectiveRate",
    }),
    value: finding({
      title: `${value} diferente do recalculado`,
      requiredContext: ["vBC", nominal, "CST", "cClassTrib"],
      sources: [
        annex(rules.value, "que compara com a Calculadora, com margem de R$ 0,01"),
        from("lc214", `${rateArticle}, e art. 348, III, "a"`),
        general("lc214", "art. 60, § 1º"),
      ],
      ...annexRule,
      fields: [`${valuePath}.${value}`],
      calculation: {
        formula: `${value} = vBC × ${nominal} × (1 − redução oficial)`,
        tolerance: "R$ 0,01",
      },
      impact: "summed",
      action: "wrongTaxValue",
    }),
  };
  // O TypeScript não deriva as chaves montadas por Object.fromEntries.
  return Object.fromEntries(
    Object.entries(entries).map(([condition, entry]) => [
      id(condition as NfseSliceCondition),
      entry,
    ]),
  ) as { readonly [Condition in NfseSliceCondition as `${Code}.${Slice}.${Condition}`]: Finding };
}

/** CR104 e CR105: tributos da nota. */
const TAX_FINDINGS = {
  ...sliceFindings("CR104", "gCBS", {
    ratesPath: "IBSCBS.valores.fed",
    valuePath: "IBSCBS.totCIBS.gCBS",
    nominal: "pCBS",
    reduction: "pRedAliqCBS",
    effective: "pAliqEfetCBS",
    value: "vCBS",
    rules: {
      missingReduction: "E1551",
      undueReduction: "E1550",
      wrongReduction: "E1553",
      wrongEffectiveRate: "E1554",
      value: "E1582",
    },
    rateArticle: "art. 346",
  }),
  ...sliceFindings("CR105", "gIBSUF", {
    ratesPath: "IBSCBS.valores.uf",
    valuePath: "IBSCBS.totCIBS.gIBS.gIBSUFTot",
    nominal: "pIBSUF",
    reduction: "pRedAliqUF",
    effective: "pAliqEfetUF",
    value: "vIBSUF",
    rules: {
      missingReduction: "E1541",
      undueReduction: "E1540",
      wrongReduction: "E1557",
      wrongEffectiveRate: "E1577",
      value: "E1568",
    },
    rateArticle: "art. 343",
  }),
  ...sliceFindings("CR105", "gIBSMun", {
    ratesPath: "IBSCBS.valores.mun",
    valuePath: "IBSCBS.totCIBS.gIBS.gIBSMunTot",
    nominal: "pIBSMun",
    reduction: "pRedAliqMun",
    effective: "pAliqEfetMun",
    value: "vIBSMun",
    rules: {
      missingReduction: "E1546",
      undueReduction: "E1545",
      wrongReduction: "E1548",
      wrongEffectiveRate: "E1549",
      value: "E1572",
    },
    rateArticle: "art. 343",
  }),
} as const;

/** CR107: alíquota nominal. O período é o das alíquotas da lei, e a rejeição só o reforça. */
const rateFinding = (group: string, tag: string, rule: string, article: string, rate: string) =>
  finding({
    title: `${tag} diferente da alíquota de 2026`,
    requiredContext: ["dCompet", "cClassTrib", "tpAmb"],
    sources: [from("lc214", article), annex(rule)],
    validity: agreed(["testYear"], "dCompet"),
    fields: [`IBSCBS.valores.${group}.${tag}`],
    calculation: { formula: `${tag} = ${rate}`, tolerance: "exato" },
    action: "wrongNominalRate",
  });

/** CR106 a CR108: totais, alíquotas e base. */
const VALUE_FINDINGS = {
  "CR106.vIBSTot": finding({
    title: "Total do IBS diferente da soma do estadual com o municipal",
    requiredContext: ["vIBSUF", "vIBSMun"],
    sources: [
      annex("E1556", "que compara com a Calculadora"),
      from("lc214", "art. 15, I (a alíquota do IBS é a soma da estadual com a municipal)"),
      DOCUMENT_DUTY,
    ],
    ...annexRule,
    fields: ["IBSCBS.totCIBS.gIBS.vIBSTot"],
    calculation: { formula: "vIBSTot = vIBSUF + vIBSMun", tolerance: "R$ 0,01" },
    impact: "summed",
    action: "wrongIbsTotal",
  }),
  "CR106.vTotNF": finding({
    title: "Total da nota diferente do valor líquido",
    outcome: "warning",
    requiredContext: ["vLiq"],
    sources: [annex("E1555", "fórmula de 2026"), DOCUMENT_DUTY],
    ...annexRule,
    fields: ["IBSCBS.totCIBS.vTotNF"],
    calculation: { formula: "vTotNF = vLiq", tolerance: "exato" },
    action: "wrongNoteTotal",
  }),
  "CR107.pIBSUF": rateFinding("uf", "pIBSUF", "E1539", "art. 343", "0,1%"),
  "CR107.pIBSMun": rateFinding("mun", "pIBSMun", "E1578", "art. 343", "0%"),
  "CR107.pCBS": rateFinding("fed", "pCBS", "E1558", "art. 346", "0,9%"),
  "CR108.vBC": finding({
    title: "Base de cálculo diferente da recalculada",
    requiredContext: ["vServ", "vDescIncond", "vISSQN", "piscofins", "tpRetPisCofins"],
    sources: [from("lc214", "art. 12, § 2º"), annex("E1530", "fórmula de 2026")],
    ...annexRule,
    fields: ["IBSCBS.valores.vBC"],
    calculation: {
      formula: "vBC = vServ − vDescIncond − vISSQN − vPis − vCofins",
      tolerance: "exato",
    },
    action: "wrongBase",
  }),
} as const;

/**
 * CR109: a lei dá a redução do cClassTrib só aos serviços de uma lista fechada de NBS. É aviso, porque a
 * nota não mostra qual dos dois códigos está errado.
 */
const nbsFinding = (detail: Pick<Finding, "title" | "sources" | "action">): Finding =>
  finding({
    outcome: "warning",
    requiredContext: ["cClassTrib", "cNBS", "dCompet"],
    validity: { decidedBy: "dCompet", official: ["lawEffective"], applied: ["testYear"] },
    fields: ["cNBS"],
    decisions: ["G8"],
    ...detail,
  });

const NBS_FINDINGS = {
  "CR109.healthNbs": nbsFinding({
    title: "cClassTrib 200029 (saúde) com NBS fora do Anexo III",
    sources: [
      from("lc214", "art. 130 e Anexo III"),
      from("classTribTable", "linha do cClassTrib 200029"),
    ],
    action: "incompatibleNbs",
  }),
  "CR109.sportsEducationNbs": nbsFinding({
    title: "cClassTrib 200041 (educação desportiva) com NBS diferente da 1.2205.12.00",
    sources: [from("lc214", "art. 141, I"), from("classTribTable", "linha do cClassTrib 200041")],
    action: "incompatibleNbs",
  }),
} as const;

/** Achados da NFS-e. O código da regra é o prefixo do id. */
export const NFSE_FINDINGS = {
  ...CODE_FINDINGS,
  ...TAX_FINDINGS,
  ...VALUE_FINDINGS,
  ...NBS_FINDINGS,
} as const satisfies Readonly<Record<`${RuleCode}.${string}`, Finding>>;

export type NfseFindingId = keyof typeof NFSE_FINDINGS;
