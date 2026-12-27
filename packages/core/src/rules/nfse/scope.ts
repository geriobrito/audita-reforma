import { formatIsoDateBr } from "../../calendar-date.js";
import type { AuditNotice, NfseNoticeGroup, ParsedNfse } from "../../types.js";
import { PERIODS, isInPeriod } from "../registry/periods.js";
import { NFSE_NOTICE_ACTIONS } from "./actions.js";
import { createNfseNotice } from "./notices.js";
import type { NfseNoticeReason } from "./notices.js";

/**
 * cClassTrib cuja nota não é conferida: a tabela da NF-e reserva os planos funerários e de animais
 * à DeRE, e o Anexo VIII da NFS-e os admite; a locação de imóvel do art. 487 tem alíquota própria.
 */
const DIVERGENT_CLASS_TRIBS: ReadonlySet<string> = new Set(["011001", "011005"]);
const REAL_ESTATE_LEASE_CLASS_TRIB = "221001";

interface OutOfScopeReason extends NfseNoticeReason {
  readonly group: NfseNoticeGroup;
}

function findRegimeReason(
  { simplesOption, statusCode }: ParsedNfse,
  isRegularConfirmed: boolean,
): OutOfScopeReason | null {
  const group = "opSimpNac";
  if (simplesOption === "2" || statusCode === "107") {
    return {
      id: "mei",
      group,
      reason:
        "o prestador é MEI, que segue as regras desse regime (LC 214/2025, art. 41, § 2º) e recolhe valor fixo mensal, e não há fonte oficial que diga como destacar o IBS e a CBS por nota",
      action: NFSE_NOTICE_ACTIONS.simples,
    };
  }
  if (simplesOption === "3") {
    return {
      id: "simples",
      group,
      reason:
        "o prestador é optante pelo Simples Nacional (ME ou EPP), que segue as regras desse regime (LC 214/2025, art. 41, § 2º), e o leiaute em produção ainda não tem campo para o IBS e a CBS apurados nele (Cronograma da NT 009 da NFS-e, Release 4)",
      action: NFSE_NOTICE_ACTIONS.simples,
    };
  }
  return simplesOption === "1" || isRegularConfirmed
    ? null
    : {
        id: "invalidRegime",
        group,
        reason: "ela não informa um regime de tributação válido do prestador",
        action: NFSE_NOTICE_ACTIONS.unknownRegime,
      };
}

function findCompetenceReason({ document }: ParsedNfse): OutOfScopeReason | null {
  const group = "dCompet";
  const competence = document.competenceDate ?? null;
  if (competence === null) {
    return {
      id: "invalidCompetence",
      group,
      reason: "a data de competência (dCompet), que define a alíquota, está ausente ou é inválida",
      action: NFSE_NOTICE_ACTIONS.invalidCompetence,
    };
  }
  // As alíquotas conferidas são as dos fatos geradores de 2026.
  if (competence < PERIODS.testYear.start) {
    return {
      id: "competenceBefore2026",
      group,
      reason: `a competência é ${formatIsoDateBr(competence)}, e as alíquotas de IBS e CBS começam nos fatos geradores de 2026`,
      action: NFSE_NOTICE_ACTIONS.outOfPeriod,
    };
  }
  return isInPeriod("testYear", competence)
    ? null
    : {
        id: "competenceAfter2026",
        group,
        reason: `a competência é ${formatIsoDateBr(competence)}, e esta versão confere NFS-e com competência até 31/12/2026`,
        action: NFSE_NOTICE_ACTIONS.outOfPeriod,
      };
}

function findOriginReasons(nfse: ParsedNfse): readonly (OutOfScopeReason | null)[] {
  const { emissionType, statusCode, issuerRole } = nfse;
  return [
    emissionType === "1"
      ? null
      : {
          id: "emissionType",
          group: "tpEmis",
          reason:
            emissionType === "2"
              ? "ela foi emitida em leiaute próprio da prefeitura e transcrita para o padrão nacional"
              : "ela não informa um tipo de emissão válido",
          action: NFSE_NOTICE_ACTIONS.transcribed,
        },
    // O MEI (107) já é tratado pelo regime.
    statusCode === "100" || statusCode === "107"
      ? null
      : {
          id: "status",
          group: "cStat",
          reason:
            statusCode === "102"
              ? "ela foi gerada por decisão judicial ou administrativa"
              : statusCode === "103"
                ? "ela é uma NFS-e avulsa"
                : "ela não informa uma situação válida",
          action: NFSE_NOTICE_ACTIONS.specialStatus,
        },
    issuerRole === "1"
      ? null
      : {
          id: "issuerRole",
          group: "tpEmit",
          reason:
            issuerRole === "2"
              ? "ela foi emitida pelo tomador do serviço"
              : issuerRole === "3"
                ? "ela foi emitida pelo intermediário do serviço"
                : "ela não informa um emitente válido",
          action: NFSE_NOTICE_ACTIONS.otherIssuer,
        },
  ];
}

/** finNFSe é obrigatório no 1.02; no 1.01, só existe dentro do grupo IBSCBS. */
function findPurposeReason({ purpose, layout, content }: ParsedNfse): OutOfScopeReason | null {
  const isExpected = layout === "1.02" || (content?.declaration ?? null) !== null;
  if (purpose === "0" || (purpose === null && !isExpected)) {
    return null;
  }
  return {
    id: purpose === "1" || purpose === "2" ? "adjustmentNote" : "invalidPurpose",
    group: "finNFSe",
    reason:
      purpose === "1"
        ? "ela é uma nota de crédito, que ajusta outra nota"
        : purpose === "2"
          ? "ela é uma nota de débito, que ajusta outra nota"
          : "ela não informa uma finalidade válida",
    action: NFSE_NOTICE_ACTIONS.adjustmentNote,
  };
}

function findOperationReasons(nfse: ParsedNfse): readonly (OutOfScopeReason | null)[] {
  const subitem = nfse.serviceCode?.slice(0, 4) ?? "";
  const classTrib = nfse.content?.declaration?.cClassTrib ?? "";
  return [
    nfse.isGovPurchase
      ? {
          id: "govPurchase",
          group: "tpEnteGov",
          reason: "ela é de compra governamental, que tem redutor e destinação próprios",
          action: NFSE_NOTICE_ACTIONS.govPurchase,
        }
      : null,
    subitem === "9903" || subitem === "9905"
      ? {
          id: subitem === "9903" ? "realEstate" : "condominium",
          group: "cTribNac",
          reason:
            subitem === "9903"
              ? "ela é de operação com imóvel (99.03), cujos redutores não aparecem por completo no XML"
              : "ela é de condomínio (99.05), que tem regime próprio",
          action: NFSE_NOTICE_ACTIONS.specialService,
        }
      : null,
    DIVERGENT_CLASS_TRIBS.has(classTrib)
      ? {
          id: "divergentTables",
          group: "cClassTrib",
          reason: `as tabelas oficiais divergem sobre o cClassTrib ${classTrib}: o Anexo VIII da NFS-e o indica para esse documento, e a IT 2025.002 v1.80, só para a DeRE`,
          action: NFSE_NOTICE_ACTIONS.divergentTables,
        }
      : null,
    classTrib === REAL_ESTATE_LEASE_CLASS_TRIB && subitem !== "9903"
      ? {
          id: "realEstateLease",
          group: "cClassTrib",
          reason: `o cClassTrib ${classTrib} é de locação de imóvel com alíquota própria`,
          action: NFSE_NOTICE_ACTIONS.specialService,
        }
      : null,
  ];
}

/** A nota não declara o regime do prestador, que o usuário pode confirmar. */
export function isRegimeUndeclared({ simplesOption, statusCode }: ParsedNfse): boolean {
  return !["1", "2", "3"].includes(simplesOption ?? "") && statusCode !== "107";
}

/**
 * Motivos para a nota inteira ficar sem conferência. Lista vazia: é do regime regular, com
 * competência de 2026, emitida pelo prestador no padrão nacional e sem caso especial.
 * isRegularConfirmed: o usuário confirmou o regime regular de uma nota que não o declara.
 */
export function findOutOfScopeNotices(
  nfse: ParsedNfse,
  isRegularConfirmed = false,
): readonly AuditNotice[] {
  const reasons: readonly (OutOfScopeReason | null)[] = [
    nfse.layout === null
      ? {
          id: "layout",
          group: "versao",
          reason: "a versão do leiaute não é a 1.01 nem a 1.02",
          action: NFSE_NOTICE_ACTIONS.unknownLayout,
        }
      : null,
    findRegimeReason(nfse, isRegularConfirmed),
    findCompetenceReason(nfse),
    ...findOriginReasons(nfse),
    findPurposeReason(nfse),
    ...findOperationReasons(nfse),
  ];
  return reasons
    .filter((item) => item !== null)
    .map((item) => createNfseNotice({ ...item, before: "NFS-e não conferida: " }));
}
