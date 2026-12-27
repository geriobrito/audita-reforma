import type { NfseNoticeName } from "../../src/rules/registry/nfse-citations.js";
import { REDUCED_60, buildNfse } from "../nfse-builder.js";
import type { NfseOptions } from "../nfse-builder.js";

/** Notas sintéticas que geram cada aviso da NFS-e. */

const MISSING: NfseOptions = { declared: false, calculated: false };
const pisCofins = (cst: string, retention = "0") =>
  `<CST>${cst}</CST><vPis>16.50</vPis><vCofins>76.00</vCofins><tpRetPisCofins>${retention}</tpRetPisCofins>`;

/** Uma nota para cada texto de cada aviso. Aviso novo sem cenário não passa no typecheck. */
export const NFSE_NOTICE_OPTIONS: Record<NfseNoticeName, readonly NfseOptions[]> = {
  layout: [{ version: "1.00" }],
  mei: [{ simplesOption: "2" }, { statusCode: "107" }],
  simples: [{ simplesOption: "3" }],
  invalidRegime: [{ simplesOption: null }],
  // Com a resposta de SCENARIO_ANSWERS (context.ts): regime regular.
  regimeConflict: [{ simplesOption: "2" }, { simplesOption: "3" }, { statusCode: "107" }],
  invalidCompetence: [{ competence: null }],
  competenceBefore2026: [{ competence: "2025-12-31" }],
  competenceAfter2026: [{ competence: "2027-01-01" }],
  emissionType: [{ emissionType: "2" }, { emissionType: "9" }],
  status: [{ statusCode: "102" }, { statusCode: "103" }, { statusCode: "999" }],
  issuerRole: [{ issuerRole: "2" }, { issuerRole: "3" }, { issuerRole: "9" }],
  adjustmentNote: [{ purpose: "1" }, { purpose: "2" }],
  invalidPurpose: [{ purpose: null }],
  govPurchase: [{ extra: { calculated: "<pRedutor>10.00</pRedutor>" } }],
  realEstate: [{ serviceCode: "990301" }],
  condominium: [{ serviceCode: "990501" }],
  divergentTables: [{ cst: "011", cClassTrib: "011001" }],
  realEstateLease: [{ cst: "221", cClassTrib: "221001" }],
  partialNbsList: ["200028", "200038", "200039", "200043", "200044"].map((cClassTrib) => ({
    ...REDUCED_60,
    cClassTrib,
    nbs: "114011600",
  })),
  disputedNbs: ["122011100", "123030000"].map((nbs) => ({
    ...REDUCED_60,
    cClassTrib: "200029",
    nbs,
  })),
  beforeMandatoryDate: [{ ...MISSING, competence: "2026-09-30" }],
  testEnvironment: [{ ...MISSING, environment: "2" }],
  invalidServiceCode: [{ ...MISSING, serviceCode: "1701" }],
  laterService: [
    { ...MISSING, serviceCode: "010301" },
    { ...MISSING, serviceCode: "990101" },
    { ...MISSING, serviceCode: "990201" },
  ],
  specificRegime: [
    { ...MISSING, serviceCode: "150101" },
    { ...MISSING, serviceCode: "042201" },
  ],
  digitalPlatform: [
    { ...MISSING, serviceCode: "100501" },
    { ...MISSING, intermediary: true },
  ],
  individualIssuer: [MISSING],
  specificRegimeRate: [
    { cst: "010", cClassTrib: "010002", cbs: { rate: "5.00", value: "42.88" } },
    { cst: "010", cClassTrib: "010002", mun: { rate: "0.05", value: "0.43" }, ibsTotal: "1.29" },
  ],
  nominalRate: [{ environment: "2", cbs: { rate: "5.00", value: "42.88" } }],
  untaxedValue: [{ cst: "410", cClassTrib: "410001" }],
  presumedCredit: [{ extra: { declaredGroup: "<cCredPres>01</cCredPres>" } }],
  creditOperation: [{ cst: "800", cClassTrib: "800001", calculated: false }],
  regularTaxation: [{ extra: { declaredGroup: "<gTribRegular/>" } }],
  deferral: [{ cbs: { deferral: "1.00" } }],
  freeTradeZone: [{ extra: { declared: "<indZFMALC>1</indZFMALC>" } }],
  baseAdjustment: [{ extra: { adjustment: "<vDedRed><vDR>10.00</vDR></vDedRed>" } }],
  missingIss: [{ iss: null }],
  pisCofins: [
    { pisCofins: null },
    { pisCofins: pisCofins("06") },
    { pisCofins: pisCofins("99") },
    { pisCofins: pisCofins("01", "1") },
    { pisCofins: pisCofins("01", "") },
  ],
  // Com a resposta de SCENARIO_ANSWERS (context.ts): não há PIS nem COFINS devidos.
  pisCofinsConflict: [{ pisCofins: pisCofins("99") }, { pisCofins: pisCofins("01", "1") }],
  negativeBase: [{ unconditionalDiscount: "990.00" }],
  unrecognizedTags: [{ extra: { calculated: "<xNovo>1</xNovo>" } }],
};

export function buildNoticeXml(name: NfseNoticeName, options: NfseOptions): string {
  const xml = buildNfse(options);
  // O emitente pessoa física não tem opção no gerador.
  return name === "individualIssuer"
    ? xml.replace("<emit><CNPJ>00000000000191</CNPJ>", "<emit><CPF>00000000191</CPF>")
    : xml;
}
