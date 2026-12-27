import type { ParsedNfeDocumentMeta, ParsedNfeIssuer, ParsedNfse } from "../types.js";
import { isInPeriod } from "../rules/registry/periods.js";
import { getSimplesModality } from "../rules/simples-regime.js";
import type { SimplesModality } from "../rules/simples-regime.js";
import { toCalendarDate } from "../calendar-date.js";
import { getAnswerLabel } from "./questions.js";
import type { NoteAnswers } from "./questions.js";

type RegimeAnswer = NonNullable<NoteAnswers["issuerRegime"]>;

interface RegimeCodes extends Pick<ParsedNfeIssuer, "taxRegimeCode" | "ibsCbsRegimeType"> {
  /** Situações da nota que combinam com a resposta, depois de completado o CRT. */
  readonly modalities: readonly SimplesModality[];
}

/** CRT que a NF-e traria em cada resposta. O tpRegimeIBSCBS da nota, se houver, é mantido. */
const REGIME_CODES: Readonly<Record<RegimeAnswer, RegimeCodes>> = {
  regular: {
    taxRegimeCode: "3",
    modalities: ["regular", "pendingPure", "pendingExcess", "pendingHybrid"],
  },
  simplesInDas: { taxRegimeCode: "1", modalities: ["pure"] },
  simplesRegularOption: { taxRegimeCode: "1", ibsCbsRegimeType: "1", modalities: ["hybrid"] },
  simplesAboveSublimit: { taxRegimeCode: "2", modalities: ["excess", "hybrid"] },
  mei: { taxRegimeCode: "4", modalities: ["mei"] },
};

/**
 * Dados da nota com o CRT confirmado, para a exigência do grupo IBSCBS. null quando o tpRegimeIBSCBS
 * que veio na nota não combina com a resposta: nesse caso, a dúvida continua.
 */
export function completeTaxRegime(
  document: ParsedNfeDocumentMeta,
  answer: RegimeAnswer,
): ParsedNfeDocumentMeta | null {
  const { issuer } = document;
  if (!issuer) {
    return null;
  }
  const { taxRegimeCode, ibsCbsRegimeType, modalities } = REGIME_CODES[answer];
  const completed = {
    ...document,
    issuer: {
      ...issuer,
      taxRegimeCode: taxRegimeCode ?? null,
      ibsCbsRegimeType: issuer.ibsCbsRegimeType ?? ibsCbsRegimeType ?? null,
    },
  };
  return modalities.includes(getSimplesModality(completed)) ? completed : null;
}

/** Regime declarado, com as respostas que o contradizem. */
interface DeclaredRegime {
  readonly label: string;
  readonly conflicts: readonly RegimeAnswer[];
}

const SIMPLES_ANSWERS = ["simplesInDas", "simplesRegularOption", "simplesAboveSublimit"] as const;

function findDeclaredNfeRegime(document: ParsedNfeDocumentMeta): DeclaredRegime | null {
  const code = document.issuer?.taxRegimeCode ?? "";
  // Antes de 2027, a opção pelo regime regular ainda não produz efeito, e a falta de tpRegimeIBSCBS
  // não a contradiz.
  const missingOption: readonly RegimeAnswer[] = isInPeriod(
    "since2027",
    toCalendarDate(document.issuedAt),
  )
    ? ["simplesRegularOption"]
    : [];
  switch (getSimplesModality(document)) {
    case "pure":
      return {
        label: "Simples Nacional, sem regime regular de IBS e CBS (CRT 1)",
        conflicts: ["regular", "simplesAboveSublimit", "mei", ...missingOption],
      };
    case "excess":
      return {
        label: "Simples Nacional, acima do sublimite (CRT 2)",
        conflicts: ["regular", "simplesInDas", "mei", ...missingOption],
      };
    case "hybrid":
      return {
        label: `Simples Nacional, com regime regular de IBS e CBS (CRT ${code} e tpRegimeIBSCBS 1)`,
        conflicts: ["regular", "simplesInDas", "mei"],
      };
    case "regular":
      return { label: "regime regular (CRT 3)", conflicts: [...SIMPLES_ANSWERS, "mei"] };
    case "pendingPure":
    case "pendingExcess":
    case "pendingHybrid":
      return {
        label: "regime regular, com opção pendente pelo Simples Nacional (CRT 3)",
        conflicts: ["mei"],
      };
    case "mei":
      return { label: "MEI (CRT 4)", conflicts: ["regular", ...SIMPLES_ANSWERS] };
    // Sem CRT, não há regime declarado; com CRT e tpRegimeIBSCBS que não combinam, a nota já tem aviso.
    case "unknown":
    case "inconsistent":
      return null;
  }
}

function findDeclaredNfseRegime({ simplesOption, statusCode }: ParsedNfse): DeclaredRegime | null {
  if (simplesOption === "2" || statusCode === "107") {
    return {
      label: simplesOption === "2" ? "MEI (opSimpNac 2)" : "MEI (cStat 107)",
      conflicts: ["regular", ...SIMPLES_ANSWERS],
    };
  }
  if (simplesOption === "3") {
    return {
      label: "Simples Nacional, ME ou EPP (opSimpNac 3)",
      conflicts: ["regular", "mei"],
    };
  }
  return simplesOption === "1"
    ? {
        label: "não optante pelo Simples Nacional (opSimpNac 1)",
        conflicts: [...SIMPLES_ANSWERS, "mei"],
      }
    : null;
}

function describeConflict(
  declared: DeclaredRegime | null,
  answer: RegimeAnswer | undefined,
): string | null {
  return answer !== undefined && declared?.conflicts.includes(answer)
    ? `A nota declara ${declared.label}, mas você confirmou "${getAnswerLabel("issuerRegime", answer)}" para este emitente`
    : null;
}

/** Frase do conflito entre o regime declarado na nota e o confirmado; null quando não há. */
export const findNfeRegimeConflict = (
  document: ParsedNfeDocumentMeta,
  { issuerRegime }: NoteAnswers,
): string | null => describeConflict(findDeclaredNfeRegime(document), issuerRegime);

export const findNfseRegimeConflict = (
  nfse: ParsedNfse,
  { issuerRegime }: NoteAnswers,
): string | null => describeConflict(findDeclaredNfseRegime(nfse), issuerRegime);

/** O que vem depois da frase do conflito: quem prevalece é o XML (decisão D2). */
export const REGIME_CONFLICT_OUTCOME = "A conferência seguiu a nota. Verifique qual está certo.";
