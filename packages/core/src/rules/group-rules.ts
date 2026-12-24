import type { ClassTribEntry, CstEntry } from "@audita-reforma/dados";
import type { SpecialIbsCbsGroup } from "../types.js";
import type { NtValidation } from "./tax-slice.js";

/** Grupo que o CST ou o cClassTrib exige ou proíbe: não há meio-termo nas tabelas oficiais. */
interface GroupRuleBase {
  readonly group: SpecialIbsCbsGroup | "gIBSCBS";
  readonly parent: "IBSCBS" | "IBSCBS.gIBSCBS";
  readonly purpose: string;
  /** Grupo exigido e ausente. */
  readonly missing: NtValidation;
  /** Grupo informado sem que o código o admita. */
  readonly notAllowed: NtValidation;
}

export type GroupRule = GroupRuleBase &
  (
    | { readonly source: "cst"; readonly requires: (cst: CstEntry) => boolean }
    | { readonly source: "cClassTrib"; readonly requires: (entry: ClassTribEntry) => boolean }
  );

/** NT 2025.002 v1.62, grupo UB. Os indicadores vêm das tabelas oficiais de packages/dados. */
export const GROUP_RULES: readonly GroupRule[] = [
  {
    group: "gIBSCBS",
    parent: "IBSCBS",
    purpose: "tributação de IBS/CBS",
    source: "cst",
    requires: (cst) => cst.flags.requiresTaxation,
    missing: { rejection: "1022", rule: "UB13-30" },
    notAllowed: { rejection: "1021", rule: "UB13-20" },
  },
  {
    group: "gIBSCBSMono",
    parent: "IBSCBS",
    purpose: "tributação monofásica",
    source: "cst",
    requires: (cst) => cst.flags.monophasic,
    missing: { rejection: "1116", rule: "UB13-40" },
    notAllowed: { rejection: "1151", rule: "UB13-39" },
  },
  {
    group: "gTransfCred",
    parent: "IBSCBS",
    purpose: "transferência de crédito",
    source: "cst",
    requires: (cst) => cst.flags.creditTransfer,
    missing: { rejection: "1132", rule: "UB13-45" },
    notAllowed: { rejection: "1131", rule: "UB13-44" },
  },
  {
    group: "gAjusteCompet",
    parent: "IBSCBS",
    purpose: "ajuste de competência",
    source: "cst",
    requires: (cst) => cst.flags.competenceAdjustment,
    missing: { rejection: "1170", rule: "UB112-20" },
    notAllowed: { rejection: "1169", rule: "UB112-10" },
  },
  {
    group: "gCredPresIBSZFM",
    parent: "IBSCBS",
    purpose: "crédito presumido de IBS na Zona Franca de Manaus",
    source: "cst",
    requires: (cst) => cst.flags.presumedCreditIbsZfm,
    missing: { rejection: "1135", rule: "UB131-30" },
    notAllowed: { rejection: "1134", rule: "UB131-20" },
  },
  {
    group: "gTribRegular",
    parent: "IBSCBS.gIBSCBS",
    purpose: "tributação regular",
    source: "cClassTrib",
    requires: (entry) => entry.flags.regularTaxation,
    missing: { rejection: "1065", rule: "UB68-10" },
    notAllowed: { rejection: "1114", rule: "UB68-11" },
  },
  {
    group: "gEstornoCred",
    parent: "IBSCBS",
    purpose: "estorno de crédito",
    source: "cClassTrib",
    requires: (entry) => entry.flags.creditReversal,
    missing: { rejection: "1173", rule: "UB116-20" },
    notAllowed: { rejection: "1172", rule: "UB116-10" },
  },
];

/** gTribCompraGov depende de a nota ser compra governamental (gCompraGov), não do código. */
export const GOV_PURCHASE_VALIDATIONS: {
  readonly missing: NtValidation;
  readonly notAllowed: NtValidation;
} = {
  missing: { rejection: "1141", rule: "UB82a-10" },
  notAllowed: { rejection: "1144", rule: "UB82a-30" },
};
