import { findClassTrib, findNbsList, isNbsInList } from "@audita-reforma/dados";
import type { IsoDate, NbsListEntry } from "@audita-reforma/dados";
import type { AuditFinding, ParsedNfse, ParsedNfseDeclaration } from "../../types.js";
import { createFinding } from "../registry/create.js";
import type { FindingId } from "../registry/create.js";
import { NFSE_FINDING_ACTIONS } from "./actions.js";
import { buildCr109LegalBasis, listNbsArticles } from "./legal-basis.js";
import type { NfseLayout } from "./legal-basis.js";

/** cClassTrib com lista fechada: NBS fora dela não combina com o código. */
const CLOSED_LISTS: ReadonlyMap<string, Extract<FindingId, `CR109.${string}`>> = new Map([
  ["200029", "CR109.healthNbs"],
  ["200041", "CR109.sportsEducationNbs"],
]);

/** "122051200" vira "1.2205.12.00", como a NBS aparece na lei. */
export function formatNbs(digits: string): string {
  return digits.replace(/^(\d)(\d{4})(\d{2})(\d{2})$/, "$1.$2.$3.$4");
}

/** O que a lista exige, para as frases do achado. */
function describeRequired(list: NbsListEntry) {
  if (list.annex !== null) {
    return {
      mismatch: "não está entre as previstas",
      expected: `NBS relacionada no Anexo ${list.annex} da LC 214/2025`,
      correction: `a do serviço no Anexo ${list.annex} da LC 214/2025`,
    };
  }
  const code = list.items.flatMap(({ nbs }) => nbs).join(" ou ");
  return { mismatch: `não é a ${code}, exigida`, expected: `NBS ${code}`, correction: code };
}

/**
 * CR109 — A NBS da nota está entre as que a lei liga ao cClassTrib. É aviso: os dois códigos não
 * combinam, mas a nota não mostra qual está errado. Sem NBS ou sem cClassTrib, não há par a comparar.
 */
export function evaluateCr109(
  { nbsCode }: Pick<ParsedNfse, "nbsCode">,
  declaration: ParsedNfseDeclaration | null,
  competence: IsoDate,
  layout: NfseLayout,
): readonly AuditFinding[] {
  const code = declaration?.cClassTrib ?? "";
  const id = CLOSED_LISTS.get(code);
  const list = findNbsList(code, competence);
  const classTrib = findClassTrib(code);
  if (
    !nbsCode ||
    id === undefined ||
    list?.coverage !== "closed" ||
    classTrib === undefined ||
    isNbsInList(list, nbsCode)
  ) {
    return [];
  }
  const nbs = formatNbs(nbsCode);
  const { mismatch, expected, correction } = describeRequired(list);
  return [
    createFinding(id, {
      itemNumber: null,
      field: "cNBS",
      message: `A NBS ${nbs} da nota ${mismatch} pela lei para o cClassTrib "${code}" (${classTrib.name}). Os dois códigos não combinam, e a nota não mostra qual deles está errado (${listNbsArticles(list).join("; ")}).`,
      expected,
      found: `NBS ${nbs}`,
      legalBasis: buildCr109LegalBasis(layout, list),
      action: NFSE_FINDING_ACTIONS.incompatibleNbs(code, correction),
    }),
  ];
}
