import type { AnswerUse } from "../../context/effects.js";
import { getAnswerLabel } from "../../context/questions.js";
import type { NoteAnswers } from "../../context/questions.js";
import { formatCentsBrl } from "../../money.js";
import type { ParsedNfseAmounts, ParsedNfseContent, ParsedNfsePisCofins } from "../../types.js";
import { createFinding } from "../registry/create.js";
import { annexRejection } from "../registry/rejections.js";
import { NFSE_FINDING_ACTIONS, NFSE_NOTICE_ACTIONS } from "./actions.js";
import type { NfseEvaluation } from "./cr101.js";
import { buildCr108LegalBasis } from "./legal-basis.js";
import type { NfseLayout } from "./legal-basis.js";
import { createNfseNotice } from "./notices.js";
import type { NfseNoticeReason } from "./notices.js";
import { findNoteCodes } from "./taxes.js";

/** CST de PIS e COFINS sem débito: alíquota zero, isenção, sem incidência e suspensão. */
const EXEMPT_CSTS: ReadonlySet<string> = new Set(["04", "06", "07", "08", "09"]);
/** CST de operação tributável com alíquota básica ou diferenciada. */
const TAXED_CSTS: ReadonlySet<string> = new Set(["01", "02"]);
/** tpRetPisCofins em que nem o PIS nem a COFINS são retidos (NT 007). */
const NOT_WITHHELD: ReadonlySet<string> = new Set(["0", "2", "8"]);
const WITHHELD = /^[1345679]$/;

/** PIS e COFINS a excluir da base, em centavos, ou por que não dá para afirmar. */
function resolvePisCofins(pisCofins: ParsedNfsePisCofins | null): number | NfseNoticeReason {
  const uncertain = (reason: string): NfseNoticeReason => ({
    id: "pisCofins",
    reason,
    action: NFSE_NOTICE_ACTIONS.pisCofins,
  });
  if (pisCofins === null) {
    return uncertain(
      "a nota não traz o PIS e a COFINS, que a lei manda excluir da base, nem diz se eles são devidos",
    );
  }
  const cst = pisCofins.cst ?? "";
  const pisCents = pisCofins.pisCents ?? 0;
  const cofinsCents = pisCofins.cofinsCents ?? 0;
  if (EXEMPT_CSTS.has(cst)) {
    return pisCents === 0 && cofinsCents === 0
      ? 0
      : uncertain(`o CST ${cst} de PIS e COFINS não gera débito, mas a nota informa valores`);
  }
  if (!TAXED_CSTS.has(cst)) {
    return uncertain("o CST de PIS e COFINS da nota não permite afirmar se eles são devidos");
  }
  const retention = pisCofins.retentionType ?? "";
  if (WITHHELD.test(retention)) {
    return uncertain(
      "a nota indica retenção de PIS ou COFINS, e a NT 007 da NFS-e relata que valores retidos foram lançados no lugar dos devidos",
    );
  }
  if (!NOT_WITHHELD.has(retention)) {
    return uncertain("a nota não diz se o PIS e a COFINS informados são os devidos ou os retidos");
  }
  return pisCents > 0 && cofinsCents > 0
    ? pisCents + cofinsCents
    : uncertain(
        `o CST ${cst} indica PIS e COFINS devidos, mas falta o valor de pelo menos um deles`,
      );
}

/** CST tributável, para a resposta do usuário. O 03, por unidade, não é conferido sem ela. */
const CONFIRMABLE_TAXED_CSTS: ReadonlySet<string> = new Set([...TAXED_CSTS, "03"]);

type PisCofinsAnswer = NonNullable<NoteAnswers["pisCofins"]>;
/** Valor a excluir da base, contradição com a nota (o que ela informa) ou null, se nada muda. */
type AnsweredPisCofins = { readonly cents: number } | { readonly conflict: string } | null;

/** Resposta do usuário para nota com PIS e COFINS ausentes, retidos ou ambíguos. */
function resolveAnsweredPisCofins(
  pisCofins: ParsedNfsePisCofins | null,
  answer: PisCofinsAnswer,
): AnsweredPisCofins {
  if (answer === "notInNote") {
    return null;
  }
  const cst = pisCofins?.cst ?? "";
  const pisCents = pisCofins?.pisCents ?? 0;
  const cofinsCents = pisCofins?.cofinsCents ?? 0;
  const hasBoth = pisCents > 0 && cofinsCents > 0;
  const values = `PIS de ${formatCentsBrl(pisCents)} e COFINS de ${formatCentsBrl(cofinsCents)}`;
  // O CST diz que não há débito, e a nota traz valores: ela já se contradiz.
  if (EXEMPT_CSTS.has(cst)) {
    return {
      conflict:
        answer === "none" ? values : `o CST ${cst} de PIS e COFINS, que não gera débito, e ${values}`,
    };
  }
  if (answer === "asDeclared") {
    return hasBoth ? { cents: pisCents + cofinsCents } : null;
  }
  if (CONFIRMABLE_TAXED_CSTS.has(cst)) {
    return { conflict: `o CST ${cst} de PIS e COFINS, de operação tributável` };
  }
  return pisCents > 0 || cofinsCents > 0 ? { conflict: values } : { cents: 0 };
}

interface ResolvedBase {
  readonly base: number | NfseNoticeReason;
  readonly answered: AnsweredPisCofins;
}

/** Base recalculada. A resposta sobre PIS e COFINS só é lida quando são eles que faltam. */
function resolveBaseWithAnswer(
  amounts: ParsedNfseAmounts,
  answer: PisCofinsAnswer | undefined,
): ResolvedBase {
  const declared = resolveBase(amounts, resolvePisCofins(amounts.pisCofins));
  if (answer === undefined || typeof declared === "number" || declared.id !== "pisCofins") {
    return { base: declared, answered: null };
  }
  const answered = resolveAnsweredPisCofins(amounts.pisCofins, answer);
  return {
    base: answered !== null && "cents" in answered ? resolveBase(amounts, answered.cents) : declared,
    answered,
  };
}

function resolveBase(
  amounts: ParsedNfseAmounts,
  pisCofins: number | NfseNoticeReason,
): number | NfseNoticeReason {
  if (amounts.hasBaseAdjustment) {
    return {
      id: "baseAdjustment",
      reason:
        "há dedução, repasse, reembolso ou outro ajuste, que depende de documentos de terceiros (Ato Conjunto RFB/CGIBS nº 12/2026, arts. 36 a 38)",
      action: NFSE_NOTICE_ACTIONS.baseAdjustment,
    };
  }
  // tribISSQN: 2 é imunidade, 3 é exportação e 4 é não incidência.
  const isIssExempt = ["2", "3", "4"].includes(amounts.issTaxationType ?? "");
  if (amounts.issCents === null && !isIssExempt) {
    return {
      id: "missingIss",
      reason: "a nota não traz o valor do ISS, que a lei manda excluir da base",
      action: NFSE_NOTICE_ACTIONS.missingIss,
    };
  }
  if (typeof pisCofins !== "number") {
    return pisCofins;
  }
  const baseCents =
    amounts.serviceCents - amounts.unconditionalDiscountCents - (amounts.issCents ?? 0) - pisCofins;
  return baseCents >= 0
    ? baseCents
    : {
        id: "negativeBase",
        reason: "os descontos e os tributos informados passam do valor do serviço",
        action: NFSE_NOTICE_ACTIONS.negativeBase,
      };
}

/**
 * CR108 — Base de cálculo em 2026: valor do serviço, menos desconto incondicional, ISS, PIS e COFINS.
 * Só confere quando a nota traz esses valores sem ambiguidade e sem ajustes, ou quando o usuário confirma
 * o que vale para o PIS e a COFINS.
 */
export function evaluateCr108(
  content: ParsedNfseContent,
  layout: NfseLayout,
  answers: NoteAnswers = {},
): NfseEvaluation {
  const { taxes, amounts } = content;
  if (taxes === null || findNoteCodes(content).cst?.flags.requiresTaxation === false) {
    return { findings: [], notices: [] };
  }
  const { base, answered } = resolveBaseWithAnswer(amounts, answers.pisCofins);
  const isConfirmed = answered !== null && "cents" in answered;
  const conflict = answered !== null && "conflict" in answered ? answered.conflict : null;
  const confirmedBy = isConfirmed ? { confirmedBy: ["pisCofins"] as const } : {};
  const uses: readonly AnswerUse[] =
    answered === null
      ? []
      : [{ question: "pisCofins", effect: isConfirmed ? "applied" : "conflict" }];
  if (typeof base !== "number") {
    return {
      uses,
      findings: [],
      notices: [
        createNfseNotice({
          ...base,
          ...confirmedBy,
          group: "vBC",
          before: "Base de cálculo não conferida: ",
          after: "O IBS e a CBS foram recalculados sobre a base informada.",
        }),
        ...(conflict !== null
          ? [
              createNfseNotice({
                id: "pisCofinsConflict",
                group: "vBC",
                reason: `A nota informa ${conflict}, mas você confirmou "${getAnswerLabel("pisCofins", answers.pisCofins ?? "")}"`,
                after: "A base continua não conferida. Verifique qual está certo.",
                action: NFSE_NOTICE_ACTIONS.pisCofinsConflict,
              }),
            ]
          : []),
      ],
    };
  }
  if (taxes.baseCents === base) {
    return { uses, findings: [], notices: [] };
  }
  const expected = formatCentsBrl(base);
  const found = formatCentsBrl(taxes.baseCents);
  return {
    uses,
    findings: [
      createFinding("CR108.vBC", {
        itemNumber: null,
        field: "IBSCBS.valores.vBC",
        message: `Base de cálculo do IBS e da CBS (${found}) diverge da recalculada (${expected}): valor do serviço, menos desconto incondicional, ISS, PIS e COFINS. O IBS e a CBS foram recalculados sobre a base informada, então o efeito desta diferença não entra no impacto em reais.`,
        expected,
        found,
        expectedCents: base,
        foundCents: taxes.baseCents,
        differenceCents: taxes.baseCents - base,
        legalBasis: buildCr108LegalBasis(layout),
        action: NFSE_FINDING_ACTIONS.wrongBase(base),
        rejection: annexRejection("E1530"),
        ...confirmedBy,
      }),
    ],
    notices: [],
  };
}
