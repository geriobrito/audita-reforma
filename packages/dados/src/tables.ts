import { CLASS_TRIB_ENTRIES } from "./generated/cclasstrib.js";
import { CRED_PRES_ENTRIES } from "./generated/ccredpres.js";
import { CST_ENTRIES } from "./generated/cst.js";
import type { ClassTribEntry, CredPresEntry, CstEntry } from "./types.js";

let cstByCode: Map<string, CstEntry> | undefined;
let classTribByCode: Map<string, ClassTribEntry> | undefined;
let credPresByCode: Map<string, CredPresEntry> | undefined;
let classTribsByCst: Map<string, readonly ClassTribEntry[]> | undefined;

export { CLASS_TRIB_ENTRIES, CRED_PRES_ENTRIES, CST_ENTRIES };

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
