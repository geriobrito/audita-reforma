import type { ClassTribEntry, CstEntry } from "@audita-reforma/dados";
import { bpsToScale4 } from "../money.js";
import type { TaxSliceName } from "./tax-slice.js";

/**
 * Percentual oficial de redução, vindo do pacote de dados: o do cClassTrib quando o CST exige
 * redução, zero quando não a admite. null quando as tabelas não permitem determiná-lo.
 */
export function findOfficialReductionScale4(
  name: TaxSliceName,
  cst: CstEntry | null,
  classTrib: ClassTribEntry | null,
): number | null {
  if (cst === null || classTrib === null) {
    return null;
  }
  if (!cst.flags.rateReduction) {
    return 0;
  }
  return bpsToScale4(name === "gCBS" ? classTrib.reductionCbsBps : classTrib.reductionIbsBps);
}
