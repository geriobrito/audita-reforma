import {
  CONTEXT_QUESTIONS,
  describeConfirmationEffect,
  getAnswerLabel,
} from "@audita-reforma/core";
import type { AppliedConfirmation } from "@audita-reforma/core";

/** Respostas do usuário que atingiram a nota, separadas do que veio do XML. */
export function ConfirmationList({
  confirmations,
}: {
  readonly confirmations: readonly AppliedConfirmation[];
}) {
  return (
    <div className="detail-block confirmations">
      <h3 className="confirmed-seal">Confirmado por você</h3>
      <ul className="confirmations__list">
        {confirmations.map((confirmation) => (
          <li key={confirmation.question}>
            {CONTEXT_QUESTIONS[confirmation.question].ask(1)}{" "}
            <strong>{getAnswerLabel(confirmation.question, confirmation.answer)}</strong>
            <span className="confirmations__effect">
              Efeito: {describeConfirmationEffect(confirmation)}.
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
