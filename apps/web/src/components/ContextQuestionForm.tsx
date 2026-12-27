import { useId, useState } from "react";
import { CONTEXT_QUESTIONS } from "@audita-reforma/core";
import type { ContextConfirmation } from "@audita-reforma/core";
import { MONTHS, countNotes, createConfirmation } from "../context-questions";
import type { OpenPeriod, PendingQuestion, QuestionNote } from "../context-questions";

/** Até aqui a lista de notas já vem aberta. */
const MAX_OPEN_NOTES = 5;

function suggestPeriod({ period, notes }: PendingQuestion): OpenPeriod | null {
  if (period === null) {
    return null;
  }
  const months = notes.flatMap(({ month }) => (month !== null ? [month] : []));
  return {
    year: period.year,
    firstMonth: Math.min(...months),
    lastMonth: Math.max(...months),
  };
}

interface MonthSelectProps {
  readonly label: string;
  readonly value: number;
  readonly limits: OpenPeriod;
  readonly onChange: (month: number) => void;
}

function MonthSelect({ label, value, limits, onChange }: MonthSelectProps) {
  const id = useId();
  return (
    <div className="context-period__field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        className="calc-field__control"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {MONTHS.map((name, index) => ({ name, month: index + 1 }))
          .filter(({ month }) => month >= limits.firstMonth && month <= limits.lastMonth)
          .map(({ name, month }) => (
            <option key={month} value={month}>
              {name}
            </option>
          ))}
      </select>
    </div>
  );
}

interface NotePickerProps {
  readonly notes: readonly QuestionNote[];
  /** Notas que a resposta vai atingir. */
  readonly includedIds: ReadonlySet<string>;
  /** Ausente quando quem decide é o período. */
  readonly onToggle?: (id: string) => void;
}

function NotePicker({ notes, includedIds, onToggle }: NotePickerProps) {
  const [isOpen, setIsOpen] = useState(notes.length <= MAX_OPEN_NOTES);
  const shown = onToggle ? notes : notes.filter(({ id }) => includedIds.has(id));
  return (
    <details
      className="context-notes"
      open={isOpen}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
    >
      <summary>
        {onToggle
          ? `Notas atingidas: ${includedIds.size} de ${notes.length}`
          : `Notas atingidas: ${includedIds.size}`}
      </summary>
      {onToggle && notes.length > 1 && (
        <p className="context-hint">Desmarque as notas em que a resposta é outra.</p>
      )}
      {isOpen && (
        <ul className="context-notes__list">
          {shown.map(({ id, file }) => (
            <li key={id}>
              {onToggle ? (
                <label className="context-option">
                  <input
                    type="checkbox"
                    autoComplete="off"
                    checked={includedIds.has(id)}
                    onChange={() => onToggle(id)}
                  />
                  <span>{file}</span>
                </label>
              ) : (
                file
              )}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

interface ContextQuestionFormProps {
  readonly pending: PendingQuestion;
  readonly disabled: boolean;
  readonly onAnswer: (issuerKey: string, confirmation: ContextConfirmation) => void;
}

/** Uma pergunta: nada vem escolhido, e a resposta só vale depois do botão. */
export function ContextQuestionForm({ pending, disabled, onAnswer }: ContextQuestionFormProps) {
  const { question, issuerKey, notes, period } = pending;
  const id = useId();
  const [answer, setAnswer] = useState<string | null>(null);
  const [excludedIds, setExcludedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [chosen, setChosen] = useState(() => suggestPeriod(pending));

  const included = notes.filter(({ id: noteId, month }) =>
    chosen !== null
      ? month !== null && month >= chosen.firstMonth && month <= chosen.lastMonth
      : !excludedIds.has(noteId),
  );
  const { ask, help, answers } = CONTEXT_QUESTIONS[question];

  const toggleNote = (noteId: string) =>
    setExcludedIds((previous) => {
      const next = new Set(previous);
      if (!next.delete(noteId)) {
        next.add(noteId);
      }
      return next;
    });

  return (
    <div className="context-question">
      <fieldset
        className="context-question__fields"
        disabled={disabled}
        aria-describedby={help !== null ? `${id}-ajuda` : undefined}
      >
        <legend>{ask(included.length || notes.length)}</legend>
        {help !== null && (
          <p id={`${id}-ajuda`} className="context-hint">
            {help}
          </p>
        )}
        <div className="context-question__columns">
          <div>
            {answers.map((option) => {
              const optionHelp = "help" in option ? option.help : undefined;
              return (
                <div key={option.id}>
                  <label className="context-option">
                    <input
                      type="radio"
                      name={id}
                      autoComplete="off"
                      value={option.id}
                      checked={answer === option.id}
                      aria-describedby={optionHelp ? `${id}-${option.id}` : undefined}
                      onChange={() => setAnswer(option.id)}
                    />
                    <span>{option.label}</span>
                  </label>
                  {optionHelp && (
                    <p id={`${id}-${option.id}`} className="context-hint context-hint--option">
                      {optionHelp}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <div>
            {period !== null && chosen !== null && (
              <div className="context-period">
                <MonthSelect
                  label={`Mês inicial, ${period.year}`}
                  value={chosen.firstMonth}
                  limits={period}
                  onChange={(firstMonth) =>
                    setChosen({
                      ...chosen,
                      firstMonth,
                      lastMonth: Math.max(firstMonth, chosen.lastMonth),
                    })
                  }
                />
                <MonthSelect
                  label={`Mês final, ${period.year}`}
                  value={chosen.lastMonth}
                  limits={period}
                  onChange={(lastMonth) =>
                    setChosen({
                      ...chosen,
                      lastMonth,
                      firstMonth: Math.min(lastMonth, chosen.firstMonth),
                    })
                  }
                />
              </div>
            )}
            <NotePicker
              notes={notes}
              includedIds={new Set(included.map(({ id: noteId }) => noteId))}
              {...(period === null ? { onToggle: toggleNote } : {})}
            />
          </div>
        </div>
      </fieldset>
      <button
        type="button"
        className="btn btn--primary context-question__apply"
        disabled={disabled || answer === null || included.length === 0}
        onClick={() => {
          if (answer !== null) {
            const noteIds = included.map(({ id: noteId }) => noteId);
            onAnswer(issuerKey, createConfirmation(pending, answer, noteIds, chosen));
          }
        }}
      >
        Aplicar a {countNotes(included.length)}
      </button>
    </div>
  );
}
