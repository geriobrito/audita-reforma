import type { ContextAnswer, QuestionId } from "../../context/questions.js";
import type { NoticeId } from "./create.js";
import { from } from "./refs.js";
import type { SourceRef, Span } from "./types.js";
import type { EntryPeriodId } from "./windows.js";

/**
 * Perguntas do contexto confirmado: a fonte de cada uma, os avisos que cada resposta pode resolver e
 * em que datas. O texto fica em context/questions.ts, que o site carrega. O teste questions.test.ts
 * aplica cada resposta a cada entrada do registro e só aceita o que está aqui.
 */
interface QuestionEntry<Question extends QuestionId> {
  readonly title: string;
  readonly sources: readonly [SourceRef, ...SourceRef[]];
  /** Aviso acrescentado quando a resposta contradiz a nota. */
  readonly conflicts: readonly NoticeId[];
  /** "Não conferido" que a resposta pode resolver. Vazio: a dúvida continua. */
  readonly answers: Readonly<
    Record<
      Exclude<ContextAnswer<Question>, "unknown">,
      Readonly<Partial<Record<NoticeId, Span<EntryPeriodId>>>>
    >
  >;
}

/** Antes de 2026, o grupo já era dispensado em qualquer regime. */
const MISSING_TAX_REGIME = { "CR001.unusableTags": ["lawEffective"] } as const;

export const QUESTIONS = {
  issuerRegime: {
    title: "Regime do emitente, quando a nota não o declara",
    sources: [
      from("jointAct4", "art. 1º, I, III e § 1º"),
      from("jointAct27", "nova redação do art. 1º, § 1º, do Ato nº 4"),
      from("lc214", 'arts. 343, 346 e 348, III, "c"'),
      from("nt2026005", "itens 2.1 e 2.3"),
      from("nfseAnnexI", "campo opSimpNac"),
    ],
    conflicts: ["NFE.regimeConflict", "NFSE.regimeConflict"],
    answers: {
      regular: { ...MISSING_TAX_REGIME, "NFSE.invalidRegime": "always" },
      simplesInDas: MISSING_TAX_REGIME,
      simplesRegularOption: MISSING_TAX_REGIME,
      simplesAboveSublimit: MISSING_TAX_REGIME,
      mei: MISSING_TAX_REGIME,
    },
  },
  specificRegime: {
    title: "Serviço de regime específico registrado na DeRE",
    sources: [
      from("jointAct12", "arts. 26, 161, 163 e 208"),
      from("decree12955", "arts. 269 a 271, 330, 340 e 345 a 347"),
      from("jointAct4", 'art. 1º, III, "d"'),
    ],
    conflicts: [],
    answers: {
      none: { "NFSE.specificRegime": ["nfseCheckedObligation"] },
      intermediationOnly: { "NFSE.specificRegime": ["nfseCheckedSpecificRegime"] },
      bankingCorrespondent: { "NFSE.specificRegime": ["nfseCheckedSpecificRegime"] },
      dere: {},
    },
  },
  digitalPlatform: {
    title: "Plataforma digital na operação",
    sources: [
      from("lc214", "art. 22, §§ 1º, 2º e 12 a 14"),
      from("jointAct7", 'nova redação do art. 1º, III, "a", do Ato nº 4'),
      from("jointAct4", 'art. 1º, III, "d"'),
    ],
    conflicts: [],
    answers: {
      none: { "NFSE.digitalPlatform": ["nfseCheckedObligation"] },
      present: {},
    },
  },
  pisCofins: {
    title: "PIS e COFINS devidos, quando a nota não os mostra sem ambiguidade",
    sources: [
      from("lc214", "art. 12, § 2º, V"),
      from("nfseReformDocuments", "NT 007, vPis e vCofins são os valores devidos"),
      { ...from("nfseAnnexI", "regra E1530"), rejection: "E1530" },
    ],
    conflicts: ["NFSE.pisCofinsConflict"],
    answers: {
      none: { "NFSE.pisCofins": ["testYear"] },
      asDeclared: { "NFSE.pisCofins": ["testYear"] },
      notInNote: {},
    },
  },
} as const satisfies { readonly [Question in QuestionId]: QuestionEntry<Question> };
