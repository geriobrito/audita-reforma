import { getRuleEntryId } from "../rules/registry/create.js";
import type { NoticeId, RuleEntryId } from "../rules/registry/create.js";
import type { AuditResult } from "../types.js";
import type { QuestionId } from "./questions.js";

/** Pergunta que cabe em uma nota. */
export interface ApplicableQuestion {
  readonly question: QuestionId;
  /**
   * true: a nota tem uma dúvida que a pergunta trata, e ela aparece em destaque. false: a nota já
   * declara o dado, e a pergunta, opcional, só serve para achar conflito (decisão D5).
   */
  readonly isHighlighted: boolean;
}

/** Aviso que abre cada pergunta por nota. O teste do registro confere os pares. */
const OPENING_NOTICES = {
  specificRegime: "NFSE.specificRegime",
  digitalPlatform: "NFSE.digitalPlatform",
  pisCofins: "NFSE.pisCofins",
} as const satisfies Readonly<Record<Exclude<QuestionId, "issuerRegime">, NoticeId>>;

/**
 * Perguntas que cabem na nota, a partir do resultado de `auditXml`, ainda não copiado nem serializado.
 * As dúvidas aparecem uma de cada vez: respondida a da DeRE, a mesma nota pode pedir a da plataforma.
 */
export function listContextQuestions(result: AuditResult): readonly ApplicableQuestion[] {
  const { document, notices } = result;
  const openNotices = new Set<RuleEntryId | undefined>(notices.map(getRuleEntryId));
  const isRegimeMissing =
    document.documentType === "NFS-e"
      ? openNotices.has("NFSE.invalidRegime")
      : !/^[1-4]$/.test(document.issuer?.taxRegimeCode ?? "");
  // Sem CNPJ, nenhuma resposta sobre a operação torna o destaque exigível.
  const hasCnpj = document.issuer?.taxIdType === "CNPJ";
  return [
    { question: "issuerRegime", isHighlighted: isRegimeMissing },
    ...(["specificRegime", "digitalPlatform", "pisCofins"] as const)
      .filter(
        (question) =>
          openNotices.has(OPENING_NOTICES[question]) && (question === "pisCofins" || hasCnpj),
      )
      .map((question) => ({ question, isHighlighted: true })),
  ];
}
