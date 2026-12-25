import { findClassTrib, findNbsList, isNbsInList } from "@audita-reforma/dados";
import type { IsoDate, NbsListEntry } from "@audita-reforma/dados";
import type { ParsedNfse, ParsedNfseDeclaration } from "../../types.js";
import { createFinding } from "../registry/create.js";
import type { FindingId } from "../registry/create.js";
import { NFSE_FINDING_ACTIONS, NFSE_NOTICE_ACTIONS } from "./actions.js";
import type { NfseEvaluation } from "./cr101.js";
import { buildCr109LegalBasis, listNbsArticles } from "./legal-basis.js";
import type { NfseLayout } from "./legal-basis.js";
import { createNfseNotice } from "./notices.js";

/** cClassTrib com lista fechada: NBS fora dela não combina com o código. */
const CLOSED_LISTS: ReadonlyMap<string, Extract<FindingId, `CR109.${string}`>> = new Map([
  ["200029", "CR109.healthNbs"],
  ["200041", "CR109.sportsEducationNbs"],
]);

/**
 * Pares fora da lista da lei em que as fontes oficiais divergem: a ferramenta não afirma que não
 * combinam. A lacuna está em NFSE.disputedNbs, no registro. Lista fechada à mão, e não lida do Anexo
 * VIII da NFS-e, que é preliminar e não é fonte de regra.
 */
const DISPUTED_NBS: ReadonlyMap<string, readonly string[]> = new Map([
  // Creche e serviços a pessoas em vulnerabilidade social.
  ["200029", ["122011100", "123030000"]],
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

/** Itens da lei sem NBS: por causa deles, a lista não permite concluir. */
function describeItemsWithoutNbs(list: NbsListEntry): string {
  const numbers = list.items.filter(({ nbs }) => nbs.length === 0).map(({ item }) => item);
  return numbers.length === 1
    ? `do item ${numbers[0]}`
    : `dos itens ${numbers.slice(0, -1).join(", ")} e ${numbers.at(-1)}`;
}

/**
 * CR109 — A NBS da nota está entre as que a lei liga ao cClassTrib? Fora de uma lista fechada, os dois
 * códigos não combinam: é aviso, porque a nota não mostra qual está errado. Fora de uma lista
 * incompleta, ou se as fontes oficiais divergem, o par não pode ser conferido. Sem NBS ou sem cClassTrib, não há par a comparar.
 */
export function evaluateNbs(
  { nbsCode }: Pick<ParsedNfse, "nbsCode">,
  declaration: ParsedNfseDeclaration | null,
  competence: IsoDate,
  layout: NfseLayout,
): NfseEvaluation {
  const code = declaration?.cClassTrib ?? "";
  const list = findNbsList(code, competence);
  const classTrib = findClassTrib(code);
  if (!nbsCode || !list || !classTrib || isNbsInList(list, nbsCode)) {
    return { findings: [], notices: [] };
  }
  const nbs = formatNbs(nbsCode);
  // O nome oficial termina com o artigo ou o anexo, que a mensagem já cita com link.
  const label = `cClassTrib "${code}" (${classTrib.name.replace(/ \([^()]*\)$/, "")})`;
  const createUnchecked = (
    id: "partialNbsList" | "disputedNbs",
    doubt: string,
  ): NfseEvaluation => ({
    findings: [],
    notices: [
      createNfseNotice({
        id,
        group: "cNBS",
        reason: `A NBS ${nbs} da nota não está entre as que a lei traz para o ${label}, mas ${doubt}. Por isso, não dá para afirmar se os dois códigos combinam (${listNbsArticles(list).join("; ")})`,
        action: NFSE_NOTICE_ACTIONS.uncheckedNbs(code),
      }),
    ],
  });
  if (list.coverage === "partial") {
    return createUnchecked(
      "partialNbsList",
      `a lei não informa a NBS ${describeItemsWithoutNbs(list)}`,
    );
  }
  if (DISPUTED_NBS.get(code)?.includes(nbsCode)) {
    return createUnchecked(
      "disputedNbs",
      "o Anexo VIII da NFS-e, tabela oficial preliminar e sem força de regra, liga os dois códigos",
    );
  }
  const id = CLOSED_LISTS.get(code);
  if (id === undefined) {
    return { findings: [], notices: [] };
  }
  const { mismatch, expected, correction } = describeRequired(list);
  const finding = createFinding(id, {
    itemNumber: null,
    field: "cNBS",
    message: `A NBS ${nbs} da nota ${mismatch} pela lei para o ${label}. Os dois códigos não combinam, e a nota não mostra qual deles está errado.`,
    expected,
    found: `NBS ${nbs}`,
    legalBasis: buildCr109LegalBasis(layout, list),
    action: NFSE_FINDING_ACTIONS.incompatibleNbs(code, correction),
  });
  return { findings: [finding], notices: [] };
}
