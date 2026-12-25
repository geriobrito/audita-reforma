import { findCst } from "@audita-reforma/dados";
import type { AuditFinding, AuditNotice, ParsedNfse, ParsedNfseContent } from "../../types.js";
import { createFinding } from "../registry/create.js";
import { isInPeriod } from "../registry/periods.js";
import { annexRejection } from "../registry/rejections.js";
import { NFSE_FINDING_ACTIONS, NFSE_NOTICE_ACTIONS } from "./actions.js";
import { buildCr101LegalBasis } from "./legal-basis.js";
import type { NfseLayout } from "./legal-basis.js";
import { createNfseNotice } from "./notices.js";
import type { NfseNoticeReason } from "./notices.js";

/** Alíneas "b" e "c", na redação do Ato Conjunto nº 7/2026: obrigação a partir de 01/03/2027. */
const LATER_SUBITEMS: Readonly<Record<string, string>> = {
  "0103": "1.03",
  "0105": "1.05",
  "0109": "1.09",
  "1601": "16.01",
};
/**
 * Serviços que podem ser registrados na DeRE (Ato Conjunto nº 12/2026, arts. 161 a 163): bancários e
 * financeiros, planos de saúde, de animais e funerários, e loterias.
 */
const SPECIFIC_REGIME_SUBITEMS: Readonly<Record<string, string>> = {
  "0422": "4.22",
  "0423": "4.23",
  "0509": "5.09",
  "1901": "19.01",
  "2503": "25.03",
};
const BANKING_ITEM = "15";
const INTERMEDIATION_ITEM = "10";
/** Item 99 da lista nacional: operações fora da lista da LC 116/2003. */
const UNLISTED_ITEM = "99";
/**
 * Subitens do item 99 com data certa (NT 007 da NFS-e): 99.02 é a alínea "e" (bens imateriais), e 99.04,
 * a "g" (locação de bens móveis). Imóveis (99.03) e condomínio (99.05) ficam fora da conferência, em
 * scope.ts.
 */
const POSTPONED_UNLISTED_SUBITEMS: ReadonlySet<string> = new Set(["9902", "9904"]);
/**
 * O 99.01 é o código residual, da alínea "h". Como o Anexo B em produção ainda não lista os outros, ele
 * pode trazer também operação das alíneas "e" a "g": o aviso cita as duas datas.
 */
const UNLISTED_START =
  "só começa em 2027: em 01/03/2027 para bens imateriais, locações e condomínio (Ato Conjunto RFB/CGIBS nº 27/2026) e em 01/01/2027 para os demais serviços (Ato Conjunto RFB/CGIBS nº 7/2026)";

/** Por que a exigência do destaque é incerta; null quando ela é certa. A primeira condição decide. */
function findUncertainty(nfse: ParsedNfse): NfseNoticeReason | null {
  const { document, serviceCode, hasIntermediary } = nfse;
  if (!isInPeriod("nfseListedServices", document.competenceDate ?? null)) {
    return {
      id: "beforeMandatoryDate",
      reason:
        "a competência é anterior a 01/10/2026, quando a obrigação começa para os serviços da lista da LC 116/2003 (Ato Conjunto RFB/CGIBS nº 4/2026)",
      action: NFSE_NOTICE_ACTIONS.beforeMandatoryDate,
    };
  }
  if (document.environmentType !== "1") {
    return {
      id: "testEnvironment",
      reason: "a nota não indica o ambiente de produção no campo tpAmb",
      action: NFSE_NOTICE_ACTIONS.testEnvironment,
    };
  }
  if (serviceCode === null || !/^[0-9]{6}$/.test(serviceCode)) {
    return {
      id: "invalidServiceCode",
      reason: "o código de tributação nacional está ausente ou é inválido",
      action: NFSE_NOTICE_ACTIONS.invalidServiceCode,
    };
  }
  const item = serviceCode.slice(0, 2);
  const subitem = serviceCode.slice(0, 4);
  const laterSubitem = LATER_SUBITEMS[subitem];
  if (laterSubitem !== undefined) {
    return {
      id: "laterService",
      reason: `no subitem ${laterSubitem} da LC 116/2003, a obrigação só começa em 01/03/2027 (Ato Conjunto RFB/CGIBS nº 7/2026)`,
      action: NFSE_NOTICE_ACTIONS.laterService,
    };
  }
  if (item === UNLISTED_ITEM) {
    return {
      id: "laterService",
      reason: `a operação está fora da lista da LC 116/2003, e a obrigação dela ${POSTPONED_UNLISTED_SUBITEMS.has(subitem) ? "só começa em 01/03/2027 (Ato Conjunto RFB/CGIBS nº 27/2026)" : UNLISTED_START}`,
      action: NFSE_NOTICE_ACTIONS.laterService,
    };
  }
  const regimeSubitem = SPECIFIC_REGIME_SUBITEMS[subitem];
  if (item === BANKING_ITEM || regimeSubitem !== undefined) {
    return {
      id: "specificRegime",
      reason: `o ${regimeSubitem !== undefined ? `subitem ${regimeSubitem}` : "item 15"} da LC 116/2003 pode ser de regime específico registrado na DeRE (Ato Conjunto RFB/CGIBS nº 12/2026, arts. 161 a 163)`,
      action: NFSE_NOTICE_ACTIONS.specificRegime,
    };
  }
  if (hasIntermediary || item === INTERMEDIATION_ITEM) {
    return {
      id: "digitalPlatform",
      reason: `${hasIntermediary ? "a nota informa um intermediário" : "o serviço é de intermediação (item 10 da LC 116/2003)"}, e, se houver plataforma digital, a obrigação só começa em 01/03/2027 (Ato Conjunto RFB/CGIBS nº 7/2026)`,
      action: NFSE_NOTICE_ACTIONS.digitalPlatform,
    };
  }
  if (document.issuer?.taxIdType !== "CNPJ") {
    return {
      id: "individualIssuer",
      reason:
        "a nota não traz um CNPJ válido do emitente, e a pessoa física pode ser nanoempreendedora, que não é contribuinte do IBS e da CBS (LC 214/2025, art. 26, IV)",
      action: NFSE_NOTICE_ACTIONS.individualIssuer,
    };
  }
  return null;
}

/** O que falta na nota; null quando o destaque está presente ou não se aplica. */
function findMissingPart(content: ParsedNfseContent): "group" | "values" | null {
  const { declaration, hasCalculatedGroup, taxes } = content;
  if (declaration === null && !hasCalculatedGroup) {
    return "group";
  }
  // Sem tributação, o leiaute 1.02 não exige os valores (regra E1515).
  const cst = declaration?.cst ? findCst(declaration.cst) : undefined;
  return taxes === null && cst?.flags.requiresTaxation === true ? "values" : null;
}

const MISSING_LABELS = {
  group: "grupo de IBS e CBS (IBSCBS) ausente na NFS-e",
  values:
    "a NFS-e declara o CST e o cClassTrib, mas não traz a base, as alíquotas e os valores de IBS e CBS",
} as const;

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface NfseEvaluation {
  readonly findings: readonly AuditFinding[];
  readonly notices: readonly AuditNotice[];
}

/** CR101 — Falta do destaque de IBS e CBS na NFS-e desde 01/10/2026. */
export function evaluateCr101(
  nfse: ParsedNfse,
  content: ParsedNfseContent,
  layout: NfseLayout,
): NfseEvaluation {
  const missing = findMissingPart(content);
  if (missing === null) {
    return { findings: [], notices: [] };
  }
  const label = MISSING_LABELS[missing];
  const uncertainty = findUncertainty(nfse);
  if (uncertainty !== null) {
    return {
      findings: [],
      notices: [
        createNfseNotice({
          ...uncertainty,
          group: "IBSCBS",
          before: `${capitalize(label)}. A exigência não foi conferida: `,
        }),
      ],
    };
  }
  return {
    findings: [
      createFinding("CR101.missingIbsCbs", {
        itemNumber: null,
        field: "IBSCBS",
        message: `${capitalize(label)}. Contraria a legislação: para este serviço, o destaque é obrigatório desde 01/10/2026, pela data de competência. A nota pode ter sido autorizada mesmo assim: os comunicados do CGNFS-e dizem que, em 2026, a falta do grupo não gera rejeição, mas deixa a nota em desconformidade.`,
        expected: "Grupo <IBSCBS> com CST, cClassTrib, base, alíquotas e valores",
        found: missing === "group" ? "ausente" : "sem os valores",
        legalBasis: buildCr101LegalBasis(layout),
        action: NFSE_FINDING_ACTIONS.missingIbsCbs,
        // A E0855 trata da falta do grupo e só está no leiaute 1.02. Os comunicados do CGNFS-e dizem que
        // essa falta não rejeita a nota.
        ...(layout === "1.02" && missing === "group"
          ? { rejection: annexRejection("E0855", "conflicting") }
          : {}),
      }),
    ],
    notices: [],
  };
}
