import { isNoteReached } from "@audita-reforma/core";
import type { AuditResult } from "@audita-reforma/core";
import type { ContextEntry } from "./context-file.js";

const MAX_LISTED_PLACES = 5;

export interface ContextTracker {
  /** Respostas que podem atingir a nota: as do emitente e as que a citam. */
  readonly findEntries: (noteId: string) => readonly ContextEntry[];
  readonly markReached: (document: AuditResult["document"], noteId: string) => void;
  /** Aviso sobre as respostas que não atingiram nenhuma nota; null quando todas atingiram. */
  readonly describeUnreached: () => string | null;
}

/** Distribui as respostas pelas notas do lote e acompanha as que não atingem nenhuma. */
export function createContextTracker(entries: readonly ContextEntry[]): ContextTracker {
  const perIssuer = entries.filter(({ note }) => note === null);
  const perNote = new Map<string, ContextEntry[]>();
  for (const entry of entries) {
    if (entry.note !== null) {
      const sameNote = perNote.get(entry.note.id);
      if (sameNote === undefined) {
        perNote.set(entry.note.id, [entry]);
      } else {
        sameNote.push(entry);
      }
    }
  }
  // "Não sei" vale o mesmo que não responder: não há o que atingir.
  const unreached = new Set(entries.filter(({ confirmation }) => confirmation.answer !== "unknown"));
  const findEntries = (noteId: string) => [...perIssuer, ...(perNote.get(noteId) ?? [])];

  return {
    findEntries,
    markReached: (document, noteId) => {
      for (const entry of findEntries(noteId)) {
        if (unreached.has(entry) && isNoteReached(entry.confirmation, document, noteId)) {
          unreached.delete(entry);
        }
      }
    },
    describeUnreached: () => {
      if (unreached.size === 0) {
        return null;
      }
      const places = [...unreached].slice(0, MAX_LISTED_PLACES).map(({ place }) => place);
      const others = unreached.size - places.length;
      const subject =
        unreached.size === 1
          ? "1 resposta do arquivo de contexto não atingiu"
          : `${unreached.size} respostas do arquivo de contexto não atingiram`;
      return `${subject} nenhuma nota conferida: ${places.join(", ")}${others > 0 ? ` e mais ${others}` : ""}. Confira o CNPJ ou CPF e o período. O regime por nota só vale quando ela não traz CNPJ nem CPF válido do emitente.`;
    },
  };
}
