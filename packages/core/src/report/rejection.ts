import type { FindingRejection, RejectionStatus } from "../types.js";
import { formatIssuedAtPtBr } from "./format-helpers.js";

/** Código da rejeição e onde ela está: "1041 (NT 2025.002 v1.62, regra UB35-10)". */
export function formatRejectionCode({ code, rule, source }: FindingRejection): string {
  return `${code} (${source}${rule !== null ? `, regra ${rule}` : ""})`;
}

const NO_DATE_STATUS: Readonly<Record<RejectionStatus, string>> = {
  active: "em produção",
  inactive: "ainda não ativa em produção",
  undated: "sem data de produção localizada",
  conflicting: "mas as fontes oficiais se contradizem sobre ela",
};

function describeStatus({ status, productionSince }: FindingRejection): string {
  if (productionSince === null) {
    return NO_DATE_STATUS[status];
  }
  const since = formatIssuedAtPtBr(productionSince);
  switch (status) {
    case "active":
      return `em produção desde ${since}`;
    case "inactive":
      return `em produção só a partir de ${since}, depois da emissão da nota`;
    case "undated":
      return `em produção desde ${since} (a nota não tem data de emissão válida para comparar)`;
    case "conflicting":
      return NO_DATE_STATUS.conflicting;
  }
}

/** Texto da rejeição prevista, com a situação dela na data da nota. O mesmo no site e na CLI. */
export function describeRejection(rejection: FindingRejection): string {
  return `${formatRejectionCode(rejection)}, ${describeStatus(rejection)}`;
}
