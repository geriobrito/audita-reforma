import type { AuditNotice } from "../types.js";
import { NOTICE_ACTIONS } from "./actions.js";
import { createNotice } from "./registry/create.js";

const MAX_LISTED_TAGS = 5;
const MAX_TAG_LENGTH = 60;

/** O nome da tag vem do XML, que é entrada hostil: limita o tamanho e os caracteres exibidos. */
function toDisplayName(tag: string): string {
  const safe = tag.replace(/[^\w./\-\u00C0-\u024F]/g, "?");
  return safe.length > MAX_TAG_LENGTH ? `${safe.slice(0, MAX_TAG_LENGTH)}…` : safe;
}

/** Lista curta das tags, com a contagem das que ficaram de fora. */
export function listUnrecognizedTags(tags: readonly string[]): string {
  const listed = tags.slice(0, MAX_LISTED_TAGS).map(toDisplayName).join(", ");
  const omitted = tags.length - MAX_LISTED_TAGS;
  return `${listed}${omitted > 0 ? ` e mais ${omitted}` : ""}`;
}

/**
 * Avisa, uma vez por item ou por total, que há tags que o esquema oficial não prevê: o que elas
 * dizem não entrou na conferência.
 */
export function buildUnrecognizedTagsNotices(
  itemNumber: number | null,
  parentGroup: "IBSCBS" | "IBSCBSTot",
  tags: readonly string[],
): readonly AuditNotice[] {
  if (tags.length === 0) {
    return [];
  }
  const prefix = itemNumber === null ? "Totais da nota" : `Item ${itemNumber}`;
  return [
    createNotice("NFE.unrecognizedTags", {
      itemNumber,
      group: "naoReconhecido",
      message: `${prefix}: o grupo ${parentGroup} tem tags que o esquema oficial da NF-e (PL_010i v1.03) não prevê: ${listUnrecognizedTags(tags)}. O conteúdo delas não foi conferido.`,
      action: NOTICE_ACTIONS.unrecognizedTags,
    }),
  ];
}
