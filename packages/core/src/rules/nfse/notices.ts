import type { AuditNotice, TaxName } from "../../types.js";

/** De onde vem o que o aviso afirma, e portanto se ele tem link. */
export type NfseNoticeSource =
  /** Citação acrescentada ao motivo. */
  | { readonly kind: "cited"; readonly citation: string }
  /** O próprio motivo já traz a citação. */
  | { readonly kind: "inReason" }
  /** Sem fonte oficial a citar, com o porquê. */
  | { readonly kind: "none"; readonly why: string };

const cited = (citation: string) => ({ kind: "cited", citation }) as const;
const IN_REASON = { kind: "inReason" } as const;

/**
 * Decisão de link de cada aviso da NFS-e. Aviso novo só compila com uma entrada aqui, e o teste
 * nfse-notice-links.test.ts exige o link de toda citação. As URLs ficam em legal-sources.ts.
 */
export const NFSE_NOTICE_SOURCES = {
  // Escopo (scope.ts)
  layout: cited("Anexo I da NFS-e"),
  mei: IN_REASON,
  simples: IN_REASON,
  invalidRegime: cited("Anexo I da NFS-e, campo opSimpNac"),
  invalidCompetence: cited("Ato Conjunto RFB/CGIBS nº 12/2026, art. 27, § 1º"),
  competenceBefore2026: cited("LC 214/2025, arts. 343 e 346"),
  competenceAfter2026: {
    kind: "none",
    why: "é um limite desta versão da ferramenta, e não uma regra oficial",
  },
  emissionType: cited("Anexo I da NFS-e, campo tpEmis"),
  status: cited("Anexo I da NFS-e, campo cStat"),
  issuerRole: cited("Anexo I da NFS-e, campo tpEmit"),
  adjustmentNote: cited("NT 009 da NFS-e, campo finNFSe"),
  invalidPurpose: cited("Anexo I da NFS-e, campo finNFSe"),
  govPurchase: cited("LC 214/2025, arts. 472 e 473"),
  realEstate: cited("LC 214/2025, arts. 258, 259 e 260"),
  condominium: cited("LC 214/2025, art. 26, § 2º"),
  divergentTables: IN_REASON,
  realEstateLease: cited("LC 214/2025, art. 487, § 2º"),
  // Falta do destaque (cr101.ts)
  beforeMandatoryDate: IN_REASON,
  testEnvironment: cited("Comunicado do CGNFS-e de 29/10/2026, item 4"),
  invalidServiceCode: cited("Anexo I da NFS-e, campo cTribNac"),
  laterService: IN_REASON,
  specificRegime: IN_REASON,
  digitalPlatform: IN_REASON,
  individualIssuer: IN_REASON,
  // Valores (taxes.ts)
  nominalRate: IN_REASON,
  untaxedValue: cited("IT 2025.002 v1.71"),
  presumedCredit: cited("tabela de crédito presumido do IT 2025.002 v1.70"),
  creditOperation: cited("IT 2025.002 v1.71"),
  regularTaxation: cited("Anexo I da NFS-e"),
  deferral: cited("IT 2025.002 v1.71"),
  freeTradeZone: cited("LC 214/2025, arts. 451 e 466"),
  // Base de cálculo (base.ts)
  baseAdjustment: IN_REASON,
  missingIss: cited("LC 214/2025, art. 12, § 2º, V"),
  pisCofins: cited("LC 214/2025, art. 12, § 2º, V"),
  negativeBase: cited("LC 214/2025, art. 12, § 2º"),
  // Leitura (index.ts)
  unrecognizedTags: cited("Anexo I da NFS-e"),
} as const satisfies Record<string, NfseNoticeSource>;

export type NfseNoticeId = keyof typeof NFSE_NOTICE_SOURCES;

/** Motivo de um aviso, com a decisão de link e o que fazer. */
export interface NfseNoticeReason {
  readonly id: NfseNoticeId;
  /** Texto sem ponto final: a citação entra logo depois dele. */
  readonly reason: string;
  readonly action: string;
}

interface NfseNoticeDetail extends NfseNoticeReason {
  readonly group: AuditNotice["group"];
  readonly tax?: TaxName;
  /** Frases antes e depois do motivo. */
  readonly before?: string;
  readonly after?: string;
}

/** Único caminho para criar um aviso da NFS-e. */
export function createNfseNotice(detail: NfseNoticeDetail): AuditNotice {
  const { id, group, tax, before = "", reason, after, action } = detail;
  const source: NfseNoticeSource = NFSE_NOTICE_SOURCES[id];
  const citation = source.kind === "cited" ? ` (${source.citation})` : "";
  return {
    code: "NOT_CHECKED",
    itemNumber: null,
    group,
    ...(tax !== undefined ? { tax } : {}),
    message: `${before}${reason}${citation}.${after !== undefined ? ` ${after}` : ""}`,
    action,
  };
}
