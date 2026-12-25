import type { PeriodId } from "./periods.js";
import { SOURCES } from "./sources.js";

/** Regra de validação da nota técnica e código da rejeição correspondente. */
export interface NtValidation {
  readonly rejection: string;
  readonly rule: NtRuleId;
  /** Nota técnica da regra, quando não é a NT 2025.002. */
  readonly note?: string;
}

interface NtRule {
  readonly rejection: string;
  readonly source: "nt2025002" | "nt2026005";
  /**
   * Primeira entrada em produção para a NF-e, pelo cronograma. Mudanças posteriores de critério estão
   * no cronograma da NT. Regra sem data de produção não sustenta erro sozinha. `scheduled` é a data
   * que o cronograma traz, embora o texto da regra o contradiga.
   */
  readonly production: PeriodId | { readonly pending: string; readonly scheduled?: PeriodId };
}

const nt2025 = <R extends string>(rejection: R, production: NtRule["production"] = "ntGeneral") =>
  ({ rejection, source: "nt2025002", production }) as const;
const simples = <R extends string>(rejection: R) =>
  ({ rejection, source: "nt2026005", production: "simplesFields" }) as const;
const FUTURE = {
  pending: 'a NT diz "implementação futura para produção", sem data',
};

/** Rejeições usadas pelas regras, conferidas no PDF da NT 2025.002 v1.62 e da NT 2026.005 v1.01. */
export const NT_RULES = {
  // Presença do IBSCBS e dos grupos
  "UB12-05": nt2025("1307", {
    scheduled: "ntApril2027",
    pending:
      'o cronograma prevê produção em 26/04/2027, mas a regra diz "implementação futura para produção"',
  }),
  "UB12-10": nt2025("1115", FUTURE),
  "UB13-20": nt2025("1021"),
  "UB13-30": nt2025("1022"),
  "UB13-39": nt2025("1151"),
  "UB13-40": nt2025("1116", FUTURE),
  "UB13-44": nt2025("1131"),
  "UB13-45": nt2025("1132"),
  "UB68-10": nt2025("1065"),
  "UB68-11": nt2025("1114"),
  "UB82a-10": nt2025("1141"),
  "UB82a-30": nt2025("1144"),
  "UB112-10": nt2025("1169", "ntFebruary2026"),
  "UB112-20": nt2025("1170", "ntFebruary2026"),
  "UB116-10": nt2025("1172", "ntFebruary2026"),
  "UB116-20": nt2025("1173", "ntFebruary2026"),
  "UB131-20": nt2025("1134", "ntFebruary2026"),
  "UB131-30": nt2025("1135", "ntFebruary2026"),
  // CST e cClassTrib
  "UB13-10": nt2025("1020"),
  "UB14-10": nt2025("1023"),
  "UB14-20": nt2025("1024"),
  "UB14-25": nt2025("1025"),
  // IBS estadual
  "UB18-10": nt2025("1026"),
  "UB18-20": nt2025("1313", "ntApril2027"),
  "UB22-10": nt2025("1029"),
  "UB22-20": nt2025("1030"),
  "UB23-10": nt2025("1031"),
  "UB24-10": nt2025("1111", "ntAugust2026"),
  "UB26-10": nt2025("1032"),
  "UB26-20": nt2025("1033"),
  "UB27-10": nt2025("1034"),
  "UB28-10": nt2025("1035"),
  "UB35-10": nt2025("1041"),
  // IBS municipal
  "UB37-10": nt2025("1036"),
  "UB37-20": nt2025("1314", "ntApril2027"),
  "UB40-10": nt2025("1044"),
  "UB40-20": nt2025("1083"),
  "UB42-10": nt2025("1045"),
  "UB43-10": nt2025("1112", "ntAugust2026"),
  "UB45-10": nt2025("1007"),
  "UB45-20": nt2025("1074"),
  "UB46-10": nt2025("1046"),
  "UB47-10": nt2025("1047"),
  "UB54-10": nt2025("1052"),
  "UB54a-10": nt2025("1150"),
  // CBS
  "UB56-10": nt2025("1037"),
  "UB56-20": nt2025("1037", "ntAugust2026"),
  "UB59-10": nt2025("1061"),
  "UB59-20": nt2025("1090"),
  "UB61-10": nt2025("1062"),
  "UB62-10": nt2025("1187", "cbsRefundBan"),
  "UB64-10": nt2025("1028"),
  "UB64-20": nt2025("1079"),
  "UB65-10": nt2025("1063"),
  "UB66-10": nt2025("1064"),
  "UB67-10": nt2025("1069"),
  // Totais
  /** Citada em "O que fazer" do IBSCBS indevido: totais sem nenhum item com o grupo. */
  "W34-10": nt2025("1118"),
  "W34-20": nt2025("1119"),
  "W38-10": nt2025("1077"),
  "W39-10": nt2025("1078"),
  "W41-10": nt2025("1080"),
  "W43-10": nt2025("1081"),
  "W44-10": nt2025("1082"),
  "W46-10": nt2025("1084"),
  "W47-10": nt2025("1085"),
  "W48-10": nt2025("1086"),
  "W53-10": nt2025("1088"),
  "W54-10": nt2025("1089"),
  "W56-10": nt2025("1091"),
  "W56a-10": nt2025("1087"),
  "W59f-10": nt2025("1176", "ntFebruary2026"),
  "W59g-10": nt2025("1177", "ntFebruary2026"),
  "W59h-10": simples("1275"),
  "W59h-20": simples("1276"),
  "W59i-10": simples("1277"),
  "W59j-10": simples("1284"),
} as const satisfies Record<string, NtRule>;

export type NtRuleId = keyof typeof NT_RULES;

const describeNote = (source: NtRule["source"]): string =>
  `${SOURCES[source].title} v${SOURCES[source].version}`;

/** Nota técnica citada quando a regra não diz outra. */
export const DEFAULT_NOTE = describeNote("nt2025002");

/** Regra pelo código, com a rejeição e a nota técnica que o relatório cita. */
export function ntRule(id: NtRuleId): NtValidation {
  const { rejection, source } = NT_RULES[id];
  return source === "nt2025002"
    ? { rejection, rule: id }
    : { rejection, rule: id, note: describeNote(source) };
}
