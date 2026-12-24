import type { RuleCode } from "../../types.js";
import type { NtRuleId } from "./nt-rules.js";
import type { PeriodId } from "./periods.js";
import { REGIMES, agreed, from, gap, general, nt } from "./refs.js";
import type { FindingEntry } from "./types.js";
import type { EntryPeriodId } from "./windows.js";

type Finding = FindingEntry<EntryPeriodId>;

/** Todo achado é erro. Só o valor do imposto do item soma no impacto. */
const finding = (
  entry: Omit<Finding, "document" | "outcome" | "impact" | "calculation"> &
    Partial<Pick<Finding, "impact" | "calculation">>,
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

/** A rejeição vale desde a produção da regra; o código aponta em qualquer data (decisão G4). */
const sinceProduction = (production: PeriodId) =>
  ({
    validity: { decidedBy: "dhEmi", official: [production], applied: "always" },
    openDecisions: ["G4"],
  }) as const;

interface GroupEntry {
  readonly group: string;
  readonly parent?: "IBSCBS" | "IBSCBS.gIBSCBS";
  /** Código do item que decide, com a tabela que traz o indicador. */
  readonly source: "CST" | "cClassTrib";
  readonly rule: NtRuleId;
  readonly production: PeriodId;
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
      nt("UB12-10"),
      DOCUMENT_DUTY,
    ],
    validity: agreed(["nfeObligation"]),
    fields: ["IBSCBS"],
    action: "missingIbsCbs",
  }),
  "CR001.missingIbsCbsSimples": finding({
    title: "IBSCBS ausente em item do optante pelo Simples Nacional",
    regimes: REGIMES.simples,
    requiredContext: ["CRT", "finNFe", "dhEmi", "dhSaiEnt ou dPrevEntrega", "CFOP", "cProdANP"],
    sources: [
      from("jointAct4", "art. 1º, § 1º, II"),
      from("jointAct7", "nova redação do art. 1º, § 1º, do Ato nº 4"),
      nt("UB12-10"),
      DOCUMENT_DUTY,
    ],
    validity: agreed(["simplesObligation"], "simplesDates"),
    fields: ["IBSCBS"],
    action: "missingIbsCbs",
  }),
  "CR001.undueIbsCbs": finding({
    title: "IBSCBS informado em NF-e de ajuste",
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
    openDecisions: ["G1"],
    action: "undueIbsCbs",
  }),
  "CR001.missing.gTribSN": finding({
    title: "gTribSN ausente em operação tributada do optante sem regime regular",
    regimes: REGIMES.simples,
    requiredContext: ["CRT", "tpRegimeIBSCBS", "finNFe", "CST", "dhEmi"],
    sources: [
      from("jointAct4", "art. 1º, § 1º, II"),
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
    openDecisions: ["G7"],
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
  openDecisions: ["G6"],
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
    ...withoutOwnRejection,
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
    ...withoutOwnRejection,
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

/** Achados da NF-e: um id por condição que gera erro. */
export const NFE_FINDINGS = {
  ...CR001_FINDINGS,
  ...CODE_FINDINGS,
} as const satisfies Readonly<Record<`${RuleCode}.${string}`, Finding>>;

export type NfeFindingId = keyof typeof NFE_FINDINGS;
