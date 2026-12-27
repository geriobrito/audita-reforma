/**
 * Perguntas do contexto confirmado: o que o XML não traz e só o usuário sabe. O texto é o que a tela e
 * a CLI mostram. As fontes, as datas e os avisos que cada resposta resolve ficam no registro
 * (rules/registry/questions.ts), e a especificação, em docs/contexto-confirmado.md.
 */

/** Resposta que vale o mesmo que não responder. */
export const UNKNOWN_ANSWER = { id: "unknown", label: "Não sei" } as const;

/** "Nesta nota" ou "Nestas N notas": as perguntas por nota valem para várias de uma vez. */
const inInvoices = (count: number): string =>
  count === 1 ? "Nesta nota" : `Nestas ${count} notas`;

export const CONTEXT_QUESTIONS = {
  issuerRegime: {
    ask: () => "Qual era o regime deste emitente no período?",
    help: null,
    answers: [
      { id: "regular", label: "Regime regular (fora do Simples Nacional)" },
      { id: "simplesInDas", label: "Simples Nacional, com IBS e CBS pagos no DAS" },
      { id: "simplesRegularOption", label: "Simples Nacional, com IBS e CBS no regime regular" },
      { id: "simplesAboveSublimit", label: "Simples Nacional, acima do sublimite" },
      { id: "mei", label: "MEI" },
      UNKNOWN_ANSWER,
    ],
  },
  specificRegime: {
    ask: (count: number) =>
      `${inInvoices(count)}, o serviço é de regime específico registrado na DeRE?`,
    help: "A DeRE é a declaração usada para serviços financeiros, planos de saúde, funerários e de saúde animal, e loterias e apostas.",
    answers: [
      { id: "none", label: "Não. O serviço não é de nenhum desses regimes" },
      {
        id: "intermediationOnly",
        label:
          "É só intermediação de consórcio, seguro, resseguro, previdência complementar, capitalização ou plano de saúde, ou assessoria de investimento ou consultoria de valores mobiliários",
        help: "Marque só se o emitente não faz outras operações que vão para a DeRE. A administradora de benefícios registra a intermediação na DeRE.",
      },
      {
        id: "bankingCorrespondent",
        label: "É atendimento prestado como correspondente registrado no Banco Central",
        help: "Marque só se o emitente não faz outras operações que vão para a DeRE.",
      },
      { id: "dere", label: "Sim, a operação é registrada na DeRE" },
      UNKNOWN_ANSWER,
    ],
  },
  digitalPlatform: {
    ask: (count: number) => `${inInvoices(count)}, houve plataforma digital na operação?`,
    help: "Plataforma digital é quem intermedeia a venda pela internet, ou por outro meio não presencial, e controla a cobrança, o pagamento, os termos e condições ou a entrega. Não conta quem só fornece acesso à internet, processa o pagamento com autorização do Banco Central, faz publicidade, ou busca e compara fornecedores sem cobrar com base nas vendas.",
    answers: [
      { id: "none", label: "Não houve plataforma digital" },
      { id: "present", label: "Houve plataforma digital, ou o emitente é a plataforma" },
      UNKNOWN_ANSWER,
    ],
  },
  pisCofins: {
    ask: (count: number) => `${inInvoices(count)}, o que vale para o PIS e a Cofins da operação?`,
    help: "A lei tira da base do IBS e da CBS o PIS e a Cofins devidos na operação, e não os retidos.",
    answers: [
      { id: "none", label: "Não há PIS nem Cofins devidos nesta operação" },
      {
        id: "asDeclared",
        label: "Os valores que estão na nota são os devidos, e não os retidos",
      },
      {
        id: "notInNote",
        label: "Há PIS ou Cofins devidos, mas o valor certo não está na nota",
      },
      UNKNOWN_ANSWER,
    ],
  },
} as const satisfies Readonly<Record<string, ContextQuestion>>;

export interface ContextAnswerOption {
  readonly id: string;
  readonly label: string;
  readonly help?: string;
}

export interface ContextQuestion {
  /** Texto da pergunta, para a quantidade de notas que ela atinge. */
  readonly ask: (invoiceCount: number) => string;
  readonly help: string | null;
  readonly answers: readonly ContextAnswerOption[];
}

export type QuestionId = keyof typeof CONTEXT_QUESTIONS;

/** Respostas de uma pergunta, inclusive "Não sei". */
export type ContextAnswer<Question extends QuestionId = QuestionId> =
  (typeof CONTEXT_QUESTIONS)[Question]["answers"][number]["id"];

/** Respostas que atingem uma nota. "Não sei" não entra: é o mesmo que não responder. */
export type NoteAnswers = {
  readonly [Question in QuestionId]?: Exclude<ContextAnswer<Question>, "unknown">;
};

export const QUESTION_IDS = Object.keys(CONTEXT_QUESTIONS) as readonly QuestionId[];

/** Texto da resposta, como o usuário a viu. */
export function getAnswerLabel(question: QuestionId, answer: string): string {
  const answers: readonly ContextAnswerOption[] = CONTEXT_QUESTIONS[question].answers;
  return answers.find(({ id }) => id === answer)?.label ?? answer;
}
