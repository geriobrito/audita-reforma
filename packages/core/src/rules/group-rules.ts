import type { ClassTribEntry, CstEntry } from "@audita-reforma/dados";
import { ntRule } from "./registry/nt-rules.js";
import type { NtValidation } from "./registry/nt-rules.js";

/** Grupo que o CST ou o cClassTrib exige ou proíbe: não há meio-termo nas tabelas oficiais. */
interface GroupRuleBase {
  readonly group:
    | "gIBSCBS"
    | "gIBSCBSMono"
    | "gTransfCred"
    | "gAjusteCompet"
    | "gCredPresIBSZFM"
    | "gTribRegular"
    | "gEstornoCred";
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
    missing: ntRule("UB13-30"),
    notAllowed: ntRule("UB13-20"),
  },
  {
    group: "gIBSCBSMono",
    parent: "IBSCBS",
    purpose: "tributação monofásica",
    source: "cst",
    requires: (cst) => cst.flags.monophasic,
    missing: ntRule("UB13-40"),
    notAllowed: ntRule("UB13-39"),
  },
  {
    group: "gTransfCred",
    parent: "IBSCBS",
    purpose: "transferência de crédito",
    source: "cst",
    requires: (cst) => cst.flags.creditTransfer,
    missing: ntRule("UB13-45"),
    notAllowed: ntRule("UB13-44"),
  },
  {
    group: "gAjusteCompet",
    parent: "IBSCBS",
    purpose: "ajuste de competência",
    source: "cst",
    requires: (cst) => cst.flags.competenceAdjustment,
    missing: ntRule("UB112-20"),
    notAllowed: ntRule("UB112-10"),
  },
  {
    group: "gCredPresIBSZFM",
    parent: "IBSCBS",
    purpose: "crédito presumido de IBS na Zona Franca de Manaus",
    source: "cst",
    requires: (cst) => cst.flags.presumedCreditIbsZfm,
    missing: ntRule("UB131-30"),
    notAllowed: ntRule("UB131-20"),
  },
  {
    group: "gTribRegular",
    parent: "IBSCBS.gIBSCBS",
    purpose: "tributação regular",
    source: "cClassTrib",
    requires: (entry) => entry.flags.regularTaxation,
    missing: ntRule("UB68-10"),
    notAllowed: ntRule("UB68-11"),
  },
  {
    group: "gEstornoCred",
    parent: "IBSCBS",
    purpose: "estorno de crédito",
    source: "cClassTrib",
    requires: (entry) => entry.flags.creditReversal,
    missing: ntRule("UB116-20"),
    notAllowed: ntRule("UB116-10"),
  },
];

/** gTribCompraGov depende de a nota ser compra governamental (gCompraGov), não do código. */
export const GOV_PURCHASE_VALIDATIONS: {
  readonly missing: NtValidation;
  readonly notAllowed: NtValidation;
} = {
  missing: ntRule("UB82a-10"),
  notAllowed: ntRule("UB82a-30"),
};
