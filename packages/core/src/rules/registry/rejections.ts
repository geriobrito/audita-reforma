import type { IsoDate } from "@audita-reforma/dados";
import type { FindingRejection } from "../../types.js";
import { DEFAULT_NOTE, NT_RULES } from "./nt-rules.js";
import type { NtValidation } from "./nt-rules.js";
import { PERIODS, isInPeriod } from "./periods.js";

/**
 * Rejeição que a nota técnica prevê para o achado, com a situação dela na data de emissão. Diz o que a
 * fonte prevê, e não que a nota seria rejeitada: ela pode já estar autorizada.
 */
export function sefazRejection(
  { rejection, rule, note }: NtValidation,
  issuedAt: IsoDate | null,
): FindingRejection {
  const { production } = NT_RULES[rule];
  const base = { code: rejection, rule, source: note ?? DEFAULT_NOTE };
  if (typeof production !== "string") {
    const isDisputed = "scheduled" in production && isInPeriod(production.scheduled, issuedAt);
    return {
      ...base,
      status: isDisputed ? "conflicting" : "inactive",
      productionSince: null,
    };
  }
  const isActive = isInPeriod(production, issuedAt);
  return {
    ...base,
    status: issuedAt === null ? "undated" : isActive ? "active" : "inactive",
    productionSince: PERIODS[production].start,
  };
}

/**
 * Regra do Anexo I da NFS-e que prevê rejeição. A data de produção de cada uma não foi localizada
 * (decisão aberta G8).
 */
export function annexRejection(
  code: string,
  status: "undated" | "conflicting" = "undated",
): FindingRejection {
  return {
    code,
    rule: null,
    source: "Anexo I da NFS-e",
    status,
    productionSince: null,
  };
}
