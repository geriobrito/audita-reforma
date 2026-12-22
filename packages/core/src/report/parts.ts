import type { LegalBasis, RuleCode } from "../types.js";
import { formatLegalBasisSummary } from "./format-helpers.js";

/**
 * Tamanho de cada parte do relatório, em caracteres. O relatório inteiro pode passar do tamanho
 * máximo de uma string (cerca de 512 Mi caracteres no V8), então nunca é montado de uma vez.
 */
const PART_LENGTH = 1024 * 1024;

/** Junta pedaços pequenos em partes de cerca de 1 Mi caracteres, para reduzir as gravações. */
export function* joinInParts(pieces: Iterable<string>): Generator<string, void, undefined> {
  let buffer: string[] = [];
  let length = 0;
  for (const piece of pieces) {
    buffer.push(piece);
    length += piece.length;
    if (length >= PART_LENGTH) {
      yield buffer.join("");
      buffer = [];
      length = 0;
    }
  }
  if (length > 0) {
    yield buffer.join("");
  }
}

export interface LegalBasisEntry {
  /** Código citado em cada achado: regra e ordem de aparição no relatório (ex.: "CR004-1"). */
  readonly id: string;
  readonly basis: LegalBasis;
  readonly summary: string;
}

export interface LegalBasisRegistry {
  /** Devolve o código da fundamentação, criando-o na primeira vez em que ela aparece. */
  readonly register: (ruleCode: RuleCode, basis: LegalBasis) => string;
  readonly entries: () => readonly LegalBasisEntry[];
}

/** Identifica a fundamentação pelo conteúdo; esquema e tabela, pelo SHA-256 da fonte. */
function buildBasisKey(ruleCode: RuleCode, basis: LegalBasis): string {
  return [
    ruleCode,
    basis.legislation,
    basis.technicalNote,
    basis.schemaProvenance.sha256,
    basis.officialTable?.sourceId ?? "",
    basis.officialTable?.sourceSha256 ?? "",
    ...basis.articles,
  ].join("\n");
}

/** Dá um código a cada fundamentação distinta, para o relatório trazer o texto uma única vez. */
export function createLegalBasisRegistry(): LegalBasisRegistry {
  const entries = new Map<string, LegalBasisEntry>();
  const countByRule = new Map<RuleCode, number>();
  return {
    register: (ruleCode, basis) => {
      const key = buildBasisKey(ruleCode, basis);
      const existing = entries.get(key);
      if (existing) {
        return existing.id;
      }
      const order = (countByRule.get(ruleCode) ?? 0) + 1;
      countByRule.set(ruleCode, order);
      const id = `${ruleCode}-${order}`;
      entries.set(key, { id, basis, summary: formatLegalBasisSummary(basis) });
      return id;
    },
    entries: () => [...entries.values()],
  };
}
