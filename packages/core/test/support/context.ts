import { CONTEXT_QUESTIONS } from "../../src/index.js";
import type { AuditResult, NoteAnswers, QuestionId } from "../../src/index.js";
import { auditNfeWithAnswers } from "../../src/rules/index.js";
import { auditNfseWithAnswers } from "../../src/rules/nfse/index.js";
import { extractNfe } from "../../src/xml/nfe-extractor.js";
import { extractNfse, isNationalNfse } from "../../src/xml/nfse-extractor.js";
import { parseXmlStrict } from "../../src/xml/parser.js";

/** Lê a nota uma vez, para auditar com várias respostas, sem o alcance nem a trava de `auditXml`. */
export function prepareAudit(xml: string): (answers?: NoteAnswers) => AuditResult {
  const root = parseXmlStrict(xml);
  if (isNationalNfse(root)) {
    const nfse = extractNfse(root);
    return (answers = {}) => auditNfseWithAnswers(nfse, answers);
  }
  const nfe = extractNfe(root);
  return (answers = {}) => auditNfeWithAnswers(nfe, answers);
}

export const auditWithAnswers = (xml: string, answers?: NoteAnswers): AuditResult =>
  prepareAudit(xml)(answers);

/** Resultado sem o campo que só o contexto acrescenta. */
export function withoutConfirmations(result: AuditResult): AuditResult {
  const copy: { -readonly [Key in keyof AuditResult]: AuditResult[Key] } = { ...result };
  delete copy.confirmations;
  return copy;
}

/** Resultado inteiro em texto, com a ordem das chaves, para comparar byte a byte. */
export const serialize = (value: unknown): string =>
  JSON.stringify(value, (_key, item: unknown) => (typeof item === "bigint" ? `${item}n` : item));

/** Cada resposta de cada pergunta, sem "Não sei". */
export const ANSWERS: readonly (readonly [QuestionId, string, NoteAnswers])[] = Object.entries(
  CONTEXT_QUESTIONS,
).flatMap(([question, { answers }]) =>
  answers
    .filter(({ id }) => id !== "unknown")
    .map(({ id }) => [question as QuestionId, id, { [question]: id } as NoteAnswers] as const),
);

/** Todas as combinações, com e sem resposta em cada pergunta. */
export const COMBINATIONS: readonly NoteAnswers[] = Object.keys(CONTEXT_QUESTIONS).reduce<
  readonly NoteAnswers[]
>(
  (partial, question) =>
    partial.flatMap((answers) => [
      answers,
      ...ANSWERS.filter(([id]) => id === question).map(([, , answer]) => ({
        ...answers,
        ...answer,
      })),
    ]),
  [{}],
);

/** Respostas de que o cenário do registro precisa, pelo id da entrada. */
export const SCENARIO_ANSWERS: Readonly<Record<string, NoteAnswers>> = {
  "NFE.regimeConflict": { issuerRegime: "mei" },
  "NFSE.regimeConflict": { issuerRegime: "regular" },
  "NFSE.pisCofinsConflict": { pisCofins: "none" },
};
