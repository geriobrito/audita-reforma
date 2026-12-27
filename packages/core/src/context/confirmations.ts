import { toCalendarDate } from "../calendar-date.js";
import type { ParsedNfeDocumentMeta } from "../types.js";
import { QUESTION_IDS, UNKNOWN_ANSWER } from "./questions.js";
import type { ContextAnswer, NoteAnswers, QuestionId } from "./questions.js";

/** Notas de um emitente em meses do mesmo ano, porque o regime muda no tempo. */
export interface IssuerPeriodScope {
  /** CNPJ ou CPF só com letras e números, como em `document.issuer.taxId`. */
  readonly issuerTaxId: string;
  readonly year: number;
  /** De 1 a 12. */
  readonly firstMonth: number;
  readonly lastMonth: number;
}

/** Notas marcadas uma a uma. Desmarcar é tirar a nota da lista. */
export interface NotesScope {
  readonly noteIds: readonly string[];
}

/** Resposta do usuário a uma pergunta, com as notas que ela atinge. */
export type ContextConfirmation =
  | {
      readonly question: "issuerRegime";
      readonly answer: ContextAnswer<"issuerRegime">;
      /** Por nota só quando ela não traz CNPJ nem CPF válido do emitente. */
      readonly scope: IssuerPeriodScope | NotesScope;
    }
  | {
      [Question in Exclude<QuestionId, "issuerRegime">]: {
        readonly question: Question;
        readonly answer: ContextAnswer<Question>;
        readonly scope: NotesScope;
      };
    }[Exclude<QuestionId, "issuerRegime">];

/** Data que situa a nota no período: competência na NFS-e e emissão na NF-e. */
export function findReferenceDate(document: ParsedNfeDocumentMeta): string | null {
  return toCalendarDate(
    (document.documentType === "NFS-e" ? document.competenceDate : document.issuedAt) ?? null,
  );
}

/** Se a resposta atinge a nota, pelo emitente e período ou por ela ter sido marcada. */
export function isNoteReached(
  { question, scope }: ContextConfirmation,
  document: ParsedNfeDocumentMeta,
  noteId: string | null,
): boolean {
  const issuerTaxId = document.issuer?.taxId ?? null;
  if ("noteIds" in scope) {
    const isPerNote = question !== "issuerRegime" || issuerTaxId === null;
    return isPerNote && noteId !== null && scope.noteIds.includes(noteId);
  }
  const date = findReferenceDate(document);
  if (issuerTaxId === null || issuerTaxId !== scope.issuerTaxId || date === null) {
    return false;
  }
  const [year, month] = date.split("-").map(Number) as [number, number, number];
  return year === scope.year && month >= scope.firstMonth && month <= scope.lastMonth;
}

/**
 * Respostas que atingem a nota; null quando nenhuma atinge. Duas respostas diferentes para a mesma
 * pergunta não dizem qual vale: a nota fica como se não houvesse resposta.
 */
export function findNoteAnswers(
  confirmations: readonly ContextConfirmation[],
  document: ParsedNfeDocumentMeta,
  noteId: string | null,
): NoteAnswers | null {
  const reaching = confirmations.filter(
    (confirmation) =>
      confirmation.answer !== UNKNOWN_ANSWER.id && isNoteReached(confirmation, document, noteId),
  );
  const answers = QUESTION_IDS.flatMap((question) => {
    const given = new Set(
      reaching.filter((item) => item.question === question).map(({ answer }) => answer),
    );
    return given.size === 1 ? [[question, [...given][0]] as const] : [];
  });
  return answers.length === 0 ? null : (Object.fromEntries(answers) as NoteAnswers);
}
