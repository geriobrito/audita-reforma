import { withConfirmation } from "../rules/registry/create.js";
import type {
  AppliedConfirmation,
  AuditFinding,
  AuditNotice,
  AuditResult,
  ParsedNfeDocumentMeta,
} from "../types.js";
import { QUESTION_IDS, getAnswerLabel } from "./questions.js";
import type { NoteAnswers, QuestionId } from "./questions.js";

/** O que uma resposta fez na nota: resolveu a dúvida da pergunta ou contradisse o XML. */
export interface AnswerUse {
  readonly question: QuestionId;
  readonly effect: "applied" | "conflict";
}

/** Uma linha por resposta que atinge a nota, na ordem das perguntas. */
export function listConfirmations(
  answers: NoteAnswers,
  uses: readonly AnswerUse[],
  document: ParsedNfeDocumentMeta,
): readonly AppliedConfirmation[] {
  return QUESTION_IDS.flatMap((question) => {
    const answer = answers[question];
    if (answer === undefined) {
      return [];
    }
    const effects = uses.filter((use) => use.question === question).map(({ effect }) => effect);
    return [
      {
        question,
        answer,
        reach:
          question === "issuerRegime" && (document.issuer?.taxId ?? null) !== null
            ? "issuerPeriod"
            : "note",
        effect: effects.includes("conflict") ? "conflict" : (effects[0] ?? "no_effect"),
      } as const,
    ];
  });
}

/** Acrescenta à mensagem as respostas de que a conferência dependeu. */
export function describeConfirmations<Occurrence extends AuditFinding | AuditNotice>(
  occurrences: readonly Occurrence[],
  answers: NoteAnswers,
): readonly Occurrence[] {
  return occurrences.map((occurrence) => {
    const labels = (occurrence.confirmedBy ?? []).map(
      (question) => `"${getAnswerLabel(question, answers[question] ?? "")}"`,
    );
    if (labels.length === 0) {
      return occurrence;
    }
    const intro =
      labels.length === 1
        ? "Conferido com base na sua confirmação"
        : "Conferido com base nas suas confirmações";
    return withConfirmation(occurrence, {
      message: `${occurrence.message} ${intro}: ${labels.join("; ")}.`,
    });
  });
}

const listErrors = ({ findings }: Pick<AuditResult, "findings">): readonly string[] =>
  findings
    .filter(({ severity }) => severity === "error")
    .map(({ ruleCode, itemNumber, field, message, differenceCents }) =>
      JSON.stringify([ruleCode, itemNumber, field, message, differenceCents ?? null]),
    );

/**
 * Trava: confirmação nunca apaga erro (decisão D3). As regras só consultam a resposta onde a nota
 * sairia como não conferida. Se um erro da conferência sem contexto faltar na conferência com ele, vale
 * a primeira, e as respostas ficam sem efeito.
 */
export function keepErrors(base: AuditResult, confirmed: AuditResult): AuditResult {
  const remaining = [...listErrors(confirmed)];
  const isEveryErrorKept = listErrors(base).every((error) => {
    const index = remaining.indexOf(error);
    if (index >= 0) {
      remaining.splice(index, 1);
    }
    return index >= 0;
  });
  return isEveryErrorKept
    ? confirmed
    : {
        ...base,
        confirmations: (confirmed.confirmations ?? []).map((confirmation) => ({
          ...confirmation,
          effect: "no_effect",
        })),
      };
}
