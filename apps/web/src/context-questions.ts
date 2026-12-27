import { findReferenceDate, isNoteReached } from "@audita-reforma/core";
import type {
  BatchInvoiceReport,
  ContextConfirmation,
  IssuerPeriodScope,
  QuestionId,
} from "@audita-reforma/core";
import { getOpenQuestions } from "./context-batch";
import type { ContextBatch } from "./context-batch";

export const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

export const countNotes = (count: number): string => `${count} ${count === 1 ? "nota" : "notas"}`;

export function describePeriod({ year, firstMonth, lastMonth }: OpenPeriod): string {
  const first = MONTHS[firstMonth - 1]!;
  return firstMonth === lastMonth
    ? `${first} de ${year}`
    : `${first} a ${MONTHS[lastMonth - 1]!} de ${year}`;
}

/** Resposta dada na tela. O número identifica a resposta para o "Desfazer". */
export interface GivenAnswer {
  readonly id: number;
  /** Emitente sob o qual ela aparece. */
  readonly issuerKey: string;
  readonly confirmation: ContextConfirmation;
}

export interface QuestionNote {
  readonly id: string;
  readonly file: string;
  /** Mês da data que situa a nota no período; null sem data válida. */
  readonly month: number | null;
}

/** Meses sem resposta, em que cabe perguntar o regime do emitente. */
export type OpenPeriod = Omit<IssuerPeriodScope, "issuerTaxId">;

/** Pergunta sem resposta, com as notas a que ela se aplica. */
export interface PendingQuestion {
  readonly key: string;
  readonly issuerKey: string;
  readonly question: QuestionId;
  readonly isHighlighted: boolean;
  /** Só no regime por emitente. Nas outras, o usuário marca as notas. */
  readonly period: OpenPeriod | null;
  readonly notes: readonly QuestionNote[];
}

export interface AnsweredQuestion {
  readonly answer: GivenAnswer;
  readonly notes: readonly QuestionNote[];
}

export interface IssuerQuestions {
  /** CNPJ ou CPF; vazio quando a nota não traz nenhum dos dois válido. */
  readonly key: string;
  readonly issuer: Pick<BatchInvoiceReport, "issuerTaxId" | "issuerTaxIdType" | "issuerName">;
  readonly highlighted: readonly PendingQuestion[];
  /** Regime que a nota já declara: a pergunta só serve para achar conflito. */
  readonly optional: readonly PendingQuestion[];
  readonly answered: readonly AnsweredQuestion[];
}

interface OpenNote extends QuestionNote {
  readonly year: number | null;
  readonly isHighlighted: boolean;
}

interface IssuerDraft {
  readonly issuer: IssuerQuestions["issuer"];
  readonly open: Map<QuestionId, OpenNote[]>;
}

const PER_NOTE_QUESTIONS = ["digitalPlatform", "specificRegime", "pisCofins"] as const;

/** Intervalos de meses do ano que nenhuma resposta sobre o regime do emitente cobre. */
function listFreePeriods(year: number, answers: readonly GivenAnswer[]): readonly OpenPeriod[] {
  const isTaken = (month: number) =>
    answers.some(
      ({ confirmation: { scope } }) =>
        "year" in scope &&
        scope.year === year &&
        month >= scope.firstMonth &&
        month <= scope.lastMonth,
    );
  const periods: OpenPeriod[] = [];
  for (let month = 1; month <= 12; month += 1) {
    if (isTaken(month)) {
      continue;
    }
    const last = periods.at(-1);
    if (last !== undefined && last.lastMonth === month - 1) {
      periods[periods.length - 1] = { ...last, lastMonth: month };
    } else {
      periods.push({ year, firstMonth: month, lastMonth: month });
    }
  }
  return periods;
}

function createPending(
  issuerKey: string,
  question: QuestionId,
  notes: readonly OpenNote[],
  isHighlighted: boolean,
  period: OpenPeriod | null = null,
): readonly PendingQuestion[] {
  if (notes.length === 0) {
    return [];
  }
  const place = period !== null ? `${period.year}-${period.firstMonth}` : isHighlighted;
  return [
    {
      // Muda quando as notas mudam, para o formulário recomeçar sem marcas antigas.
      key: [issuerKey, question, place, notes[0]!.id, notes.length].join("|"),
      issuerKey,
      question,
      isHighlighted,
      period,
      notes,
    },
  ];
}

/** O regime vale para o emitente e o período; sem CNPJ nem CPF válido, para as notas marcadas. */
function listRegimeQuestions(
  issuerKey: string,
  notes: readonly OpenNote[],
  answers: readonly GivenAnswer[],
): readonly PendingQuestion[] {
  if (issuerKey === "") {
    return [true, false].flatMap((isHighlighted) =>
      createPending(
        issuerKey,
        "issuerRegime",
        notes.filter((note) => note.isHighlighted === isHighlighted),
        isHighlighted,
      ),
    );
  }
  const years = [...new Set(notes.flatMap(({ year }) => (year !== null ? [year] : [])))].sort();
  return years.flatMap((year) =>
    listFreePeriods(year, answers).flatMap((period) => {
      const inside = notes.filter(
        (note) =>
          note.year === year &&
          note.month !== null &&
          note.month >= period.firstMonth &&
          note.month <= period.lastMonth,
      );
      return createPending(
        issuerKey,
        "issuerRegime",
        inside,
        inside.some(({ isHighlighted }) => isHighlighted),
        period,
      );
    }),
  );
}

/** Perguntas do lote, por emitente, na ordem das notas. */
export function listIssuerQuestions(
  batch: ContextBatch,
  answers: readonly GivenAnswer[],
): readonly IssuerQuestions[] {
  const drafts = new Map<string, IssuerDraft>();
  const notesByAnswer = new Map<number, QuestionNote[]>();

  for (const note of batch.notes) {
    const invoice = batch.baseReport.invoices[Number(note.id)]!;
    const key = invoice.issuerTaxId ?? "";
    const draft = drafts.get(key) ?? { issuer: invoice, open: new Map() };
    drafts.set(key, draft);

    const [year = null, month = null] =
      findReferenceDate(note.document)?.split("-").map(Number) ?? [];
    const listed = { id: note.id, file: invoice.displayPath, month };
    const answered = new Set<QuestionId>();
    for (const { id, confirmation } of answers) {
      if (isNoteReached(confirmation, note.document, note.id)) {
        answered.add(confirmation.question);
        const reached = notesByAnswer.get(id);
        if (reached === undefined) {
          notesByAnswer.set(id, [listed]);
        } else {
          reached.push(listed);
        }
      }
    }
    for (const { question, isHighlighted } of getOpenQuestions(batch, note)) {
      if (!answered.has(question)) {
        const open = draft.open.get(question) ?? [];
        draft.open.set(question, open);
        open.push({ ...listed, year, isHighlighted });
      }
    }
  }

  return [...drafts].map(([key, { issuer, open }]) => {
    const ownAnswers = answers.filter(({ issuerKey }) => issuerKey === key);
    const pending = [
      ...listRegimeQuestions(key, open.get("issuerRegime") ?? [], ownAnswers),
      ...PER_NOTE_QUESTIONS.flatMap((question) =>
        createPending(key, question, open.get(question) ?? [], true),
      ),
    ];
    return {
      key,
      issuer,
      highlighted: pending.filter(({ isHighlighted }) => isHighlighted),
      optional: pending.filter(({ isHighlighted }) => !isHighlighted),
      answered: ownAnswers.map((answer) => ({ answer, notes: notesByAnswer.get(answer.id) ?? [] })),
    };
  });
}

/** Monta a confirmação do núcleo a partir da pergunta respondida na tela. */
export function createConfirmation(
  { question, issuerKey, period }: PendingQuestion,
  answer: string,
  noteIds: readonly string[],
  chosen: OpenPeriod | null,
): ContextConfirmation {
  const scope =
    period !== null && chosen !== null ? { issuerTaxId: issuerKey, ...chosen } : { noteIds };
  // A tela só oferece as respostas da própria pergunta, com o alcance que ela admite.
  return { question, answer, scope } as ContextConfirmation;
}
