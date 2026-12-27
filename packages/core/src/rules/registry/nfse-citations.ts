import type { NfseNoticeId } from "./nfse-notices.js";

/** Aviso da NFS-e sem o prefixo do registro. */
export type NfseNoticeName = NfseNoticeId extends `NFSE.${infer Name}` ? Name : never;

/**
 * Citação acrescentada ao motivo de cada aviso da NFS-e. null: o motivo já cita a fonte, ou o registro
 * traz só uma lacuna. Fica separado do registro para não pesar no site; o teste
 * nfse-notice-links.test.ts confere os dois e exige o link de toda citação.
 */
export const NFSE_CITATIONS: Readonly<Record<NfseNoticeName, string | null>> = {
  // Escopo (scope.ts)
  layout: "Anexo I da NFS-e",
  mei: null,
  simples: null,
  invalidRegime: "Anexo I da NFS-e, campo opSimpNac",
  regimeConflict: "Anexo I da NFS-e, campos opSimpNac e cStat",
  invalidCompetence: "Ato Conjunto RFB/CGIBS nº 12/2026, art. 27, § 1º",
  competenceBefore2026: "LC 214/2025, arts. 343 e 346",
  competenceAfter2026: null,
  emissionType: "Anexo I da NFS-e, campo tpEmis",
  status: "Anexo I da NFS-e, campo cStat",
  issuerRole: "Anexo I da NFS-e, campo tpEmit",
  adjustmentNote: "NT 009 da NFS-e, campo finNFSe",
  invalidPurpose: "Anexo I da NFS-e, campo finNFSe",
  govPurchase: "LC 214/2025, arts. 472 e 473",
  realEstate: "LC 214/2025, arts. 258, 259 e 260",
  condominium: "LC 214/2025, art. 26, § 2º",
  divergentTables: null,
  realEstateLease: "LC 214/2025, art. 487, § 2º",
  // Códigos (nbs.ts)
  partialNbsList: null,
  disputedNbs: null,
  // Falta do destaque (cr101.ts)
  beforeMandatoryDate: null,
  testEnvironment: "Comunicado do CGNFS-e de 29/10/2026, item 4",
  invalidServiceCode: "Anexo I da NFS-e, campo cTribNac",
  laterService: null,
  specificRegime: null,
  digitalPlatform: null,
  individualIssuer: null,
  // Valores (taxes.ts)
  specificRegimeRate: null,
  nominalRate: null,
  untaxedValue: "IT 2025.002 v1.80",
  presumedCredit: "tabela de crédito presumido do IT 2025.002 v1.70",
  creditOperation: "IT 2025.002 v1.80",
  regularTaxation: "Anexo I da NFS-e",
  deferral: "IT 2025.002 v1.80",
  freeTradeZone: "LC 214/2025, arts. 451 e 466",
  // Base de cálculo (base.ts)
  baseAdjustment: null,
  missingIss: "LC 214/2025, art. 12, § 2º, V",
  pisCofins: "LC 214/2025, art. 12, § 2º, V",
  negativeBase: "LC 214/2025, art. 12, § 2º",
  pisCofinsConflict: "LC 214/2025, art. 12, § 2º, V",
  // Leitura (index.ts)
  unrecognizedTags: "Anexo I da NFS-e",
};
