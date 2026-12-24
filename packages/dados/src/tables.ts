import { CLASS_TRIB_ENTRIES } from "./generated/cclasstrib.js";
import { CBS_RATE_ENTRIES } from "./generated/cbs-rates.js";
import { CRED_PRES_ENTRIES } from "./generated/ccredpres.js";
import { CST_ENTRIES } from "./generated/cst.js";
import { GOV_PURCHASE_REDUCTION_ENTRIES } from "./generated/gov-purchase-reductions.js";
import type {
  CbsRateEntry,
  ClassTribEntry,
  CredPresEntry,
  CstEntry,
  GovPurchaseReductionEntry,
  IsoDate,
} from "./types.js";
import { isValidAtDate } from "./validity.js";

let cstByCode: Map<string, CstEntry> | undefined;
let classTribByCode: Map<string, ClassTribEntry> | undefined;
let credPresByCode: Map<string, CredPresEntry> | undefined;
let classTribsByCst: Map<string, readonly ClassTribEntry[]> | undefined;

export {
  CBS_RATE_ENTRIES,
  CLASS_TRIB_ENTRIES,
  CRED_PRES_ENTRIES,
  CST_ENTRIES,
  GOV_PURCHASE_REDUCTION_ENTRIES,
};

export function getAllCsts(): readonly CstEntry[] {
  return CST_ENTRIES;
}

export function findCst(code: string): CstEntry | undefined {
  cstByCode ??= new Map(CST_ENTRIES.map((entry) => [entry.code, entry]));
  return cstByCode.get(code);
}

export function getAllClassTribs(): readonly ClassTribEntry[] {
  return CLASS_TRIB_ENTRIES;
}

export function findClassTrib(code: string): ClassTribEntry | undefined {
  classTribByCode ??= new Map(CLASS_TRIB_ENTRIES.map((entry) => [entry.code, entry]));
  return classTribByCode.get(code);
}

export function findClassTribsByCst(cstCode: string): readonly ClassTribEntry[] {
  if (!classTribsByCst) {
    classTribsByCst = new Map();
    for (const cst of CST_ENTRIES) {
      classTribsByCst.set(
        cst.code,
        CLASS_TRIB_ENTRIES.filter((entry) => entry.cst === cst.code),
      );
    }
  }
  return classTribsByCst.get(cstCode) ?? [];
}

export function getAllCredPres(): readonly CredPresEntry[] {
  return CRED_PRES_ENTRIES;
}

export function findCredPres(code: string): CredPresEntry | undefined {
  credPresByCode ??= new Map(CRED_PRES_ENTRIES.map((entry) => [entry.code, entry]));
  return credPresByCode.get(code);
}

/** Linha da tabela de alíquotas da CBS para a data. `rateBps` é null se ela ainda não traz número. */
export function findCbsRate(isoDate: IsoDate): CbsRateEntry | undefined {
  return CBS_RATE_ENTRIES.find((entry) => isValidAtDate(entry.validity, isoDate));
}

/** Linha da tabela oficial do redutor de compras governamentais da CBS para a data. */
export function findGovPurchaseReduction(isoDate: IsoDate): GovPurchaseReductionEntry | undefined {
  return GOV_PURCHASE_REDUCTION_ENTRIES.find((entry) => isValidAtDate(entry.validity, isoDate));
}
