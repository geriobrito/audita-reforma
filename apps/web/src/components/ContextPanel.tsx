import { useEffect, useMemo, useRef, useState } from "react";
import { CONTEXT_QUESTIONS, formatTaxId, getAnswerLabel } from "@audita-reforma/core";
import type { ContextConfirmation } from "@audita-reforma/core";
import type { ContextBatch } from "../context-batch";
import { countNotes, describePeriod, listIssuerQuestions } from "../context-questions";
import type {
  AnsweredQuestion,
  GivenAnswer,
  IssuerQuestions,
  PendingQuestion,
} from "../context-questions";
import { ContextQuestionForm } from "./ContextQuestionForm";

/** Emitentes mostrados de cada vez, para um lote com milhares deles não travar a página. */
const PAGE_SIZE = 20;
const TITLE_ID = "context-heading";
const isUnknown = ({ confirmation }: GivenAnswer): boolean => confirmation.answer === "unknown";
const undoButtonId = (answerId: number): string => `desfazer-${answerId}`;

export interface ContextPanelProps {
  readonly batch: ContextBatch;
  readonly answers: readonly GivenAnswer[];
  /** Conferindo de novo, ou lendo outro lote. */
  readonly isBusy: boolean;
  /** O que a última resposta ou o último "Desfazer" fez. */
  readonly status: string;
  readonly onAnswer: (issuerKey: string, confirmation: ContextConfirmation) => void;
  readonly onUndo: (answerId: number) => void;
  readonly onUndoAll: () => void;
}

function describeIssuer({ issuer, key }: IssuerQuestions): string {
  if (key === "") {
    return "Emitente sem CNPJ nem CPF válido";
  }
  const taxId = formatTaxId(issuer.issuerTaxId, issuer.issuerTaxIdType);
  return issuer.issuerName !== null ? `${taxId} — ${issuer.issuerName}` : taxId;
}

interface AnsweredCardProps {
  readonly answered: AnsweredQuestion;
  readonly isBusy: boolean;
  readonly onUndo: (answerId: number) => void;
}

function AnsweredCard({ answered: { answer, notes }, isBusy, onUndo }: AnsweredCardProps) {
  const { question, answer: answerId, scope } = answer.confirmation;
  const isKnown = !isUnknown(answer);
  return (
    <div className={`context-answer${isKnown ? "" : " context-answer--unknown"}`}>
      <div className="context-answer__text">
        {isKnown && <span className="confirmed-seal">Confirmado por você</span>}
        <p className="context-answer__question">
          {CONTEXT_QUESTIONS[question].ask(notes.length)}
        </p>
        <p className="context-answer__label">{getAnswerLabel(question, answerId)}</p>
        <p className="context-hint">
          {"year" in scope && `${describePeriod(scope)}, `}
          {countNotes(notes.length)}
          {!isKnown && ". Tudo continua como estava."}
        </p>
      </div>
      <button
        type="button"
        id={undoButtonId(answer.id)}
        className="btn btn--secondary"
        disabled={isBusy}
        onClick={() => onUndo(answer.id)}
      >
        Desfazer
        <span className="sr-only">: {getAnswerLabel(question, answerId)}</span>
      </button>
    </div>
  );
}

interface IssuerListProps extends Pick<ContextPanelProps, "isBusy" | "onAnswer" | "onUndo"> {
  readonly groups: readonly IssuerQuestions[];
  readonly getPending: (group: IssuerQuestions) => readonly PendingQuestion[];
  readonly showAnswers: boolean;
}

function IssuerList({
  groups,
  getPending,
  showAnswers,
  isBusy,
  onAnswer,
  onUndo,
}: IssuerListProps) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  return (
    <>
      {groups.slice(0, limit).map((group) => (
        <section
          key={group.key}
          className={`context-issuer${
            group.answered.every(({ answer }) => isUnknown(answer)) ? " context-issuer--open" : ""
          }`}
        >
          <h3 className="context-issuer__title">{describeIssuer(group)}</h3>
          {showAnswers &&
            group.answered.map((answered) => (
              <AnsweredCard
                key={answered.answer.id}
                answered={answered}
                isBusy={isBusy}
                onUndo={onUndo}
              />
            ))}
          {getPending(group).map((pending) => (
            <ContextQuestionForm
              key={pending.key}
              pending={pending}
              disabled={isBusy}
              onAnswer={onAnswer}
            />
          ))}
        </section>
      ))}
      {groups.length > limit && (
        <button
          type="button"
          className="btn btn--ghost context-more"
          onClick={() => setLimit(limit + PAGE_SIZE)}
        >
          Mostrar mais emitentes ({groups.length - limit})
        </button>
      )}
    </>
  );
}

/** Perguntas sobre o que o XML não traz. Só aparece se houver pergunta ou resposta no lote. */
export function ContextPanel({
  batch,
  answers,
  isBusy,
  status,
  onAnswer,
  onUndo,
  onUndoAll,
}: ContextPanelProps) {
  const [isOptionalOpen, setIsOptionalOpen] = useState(false);
  const issuers = useMemo(() => listIssuerQuestions(batch, answers), [batch, answers]);
  const main = issuers.filter(
    ({ highlighted, answered }) => highlighted.length + answered.length > 0,
  );
  const optional = issuers.filter(({ optional: questions }) => questions.length > 0);

  // O formulário respondido, ou o botão "Desfazer" usado, sai da tela: o foco vai para o que ficou.
  const shownAnswers = useRef(answers);
  useEffect(() => {
    const previous = shownAnswers.current;
    shownAnswers.current = answers;
    if (previous === answers) {
      return;
    }
    const added = answers.find(({ id }) => !previous.some((item) => item.id === id));
    const target =
      (added !== undefined && document.getElementById(undoButtonId(added.id))) ||
      document.getElementById(TITLE_ID);
    target?.focus();
  }, [answers]);

  if (main.length + optional.length === 0) {
    return null;
  }
  const lists = { isBusy, onAnswer, onUndo };
  return (
    <section
      className={`card context${answers.every(isUnknown) ? " context--open" : ""}`}
      aria-labelledby={TITLE_ID}
    >
      <div className="section-header context-header">
        <div className="section-header__text">
          <h2 id={TITLE_ID} className="section-title" tabIndex={-1}>
            Confirmar informações
          </h2>
          <p className="section-subtitle context-intro">
            O XML nem sempre traz tudo o que a conferência precisa. Sua resposta só muda o que sairia
            como não conferido: ela não retira erro e pode revelar uma divergência. Na dúvida, deixe
            sem resposta ou escolha &ldquo;Não sei&rdquo;. As respostas ficam só nesta página e somem
            ao recarregar ou limpar o lote.
          </p>
        </div>
        {answers.length > 0 && (
          <button
            type="button"
            className="btn btn--secondary"
            disabled={isBusy}
            onClick={onUndoAll}
          >
            Desfazer todas
          </button>
        )}
      </div>

      <p className="context-status" role="status">
        {status}
      </p>
      {batch.unreadable.length > 0 && (
        <div className="error-banner" role="alert">
          <strong>Resposta não aplicada:</strong> não foi possível ler de novo{" "}
          {countNotes(batch.unreadable.length)}, porque o arquivo mudou ou saiu do lugar depois da
          conferência. Vale o resultado sem as suas respostas. Selecione os arquivos outra vez para
          usá-las.
        </div>
      )}

      <IssuerList
        groups={main}
        getPending={({ highlighted }) => highlighted}
        showAnswers
        {...lists}
      />

      {optional.length > 0 && (
        <details
          className="context-optional"
          open={isOptionalOpen}
          onToggle={(event) => setIsOptionalOpen(event.currentTarget.open)}
        >
          <summary>Opcional: conferir o regime que a nota declara</summary>
          <p className="context-hint">
            A nota já informa o regime do emitente. Responda só se quiser saber se ele está certo: se
            a sua resposta for diferente, a nota ganha um aviso, e a conferência continua seguindo a
            nota.
          </p>
          {isOptionalOpen && (
            <IssuerList
              groups={optional}
              getPending={({ optional: questions }) => questions}
              showAnswers={false}
              {...lists}
            />
          )}
        </details>
      )}
    </section>
  );
}
