import type { ValidityPeriod } from "@audita-reforma/dados";
import { PERIODS } from "./periods.js";
import type { PeriodId } from "./periods.js";

/**
 * Janelas em que cada condição vale, calculadas a partir de PERIODS para não repetir datas. Servem ao
 * registro e aos testes: o código das regras lê só PERIODS.
 */

const DAY_MS = 86_400_000;

function shiftDay(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

type StartId = {
  [Id in PeriodId]: (typeof PERIODS)[Id]["start"] extends string ? Id : never;
}[PeriodId];
type EndId = {
  [Id in PeriodId]: (typeof PERIODS)[Id]["end"] extends string ? Id : never;
}[PeriodId];

const before = (id: StartId): ValidityPeriod => ({
  start: null,
  end: shiftDay(PERIODS[id].start, -1),
});
const after = (id: EndId): ValidityPeriod => ({ start: shiftDay(PERIODS[id].end, 1), end: null });
/** Do início de um período até a véspera do outro. */
const between = (first: StartId, next: StartId): ValidityPeriod => ({
  start: PERIODS[first].start,
  end: shiftDay(PERIODS[next].start, -1),
});
/** Do início do primeiro ao fim do segundo. */
const through = (first: StartId, last: EndId): ValidityPeriod => ({
  start: PERIODS[first].start,
  end: PERIODS[last].end,
});

export const WINDOWS = {
  beforeLaw: before("lawEffective"),
  beforeTestRates: before("testRates"),
  /** Lei em vigor e obrigação da NF-e ainda não iniciada. */
  lawToNfeObligation: between("lawEffective", "nfeObligation"),
  /** Lei em vigor e obrigação da pessoa física ainda não iniciada. */
  lawToIndividualObligation: between("lawEffective", "individualObligation"),
  nfeToImportObligation: between("nfeObligation", "importObligation"),
  beforeMonophasic: before("monophasicObligation"),
  /** Combustível do optante pelo Simples: a obrigação dele começa depois. */
  monophasicToSimples: between("monophasicObligation", "simplesObligation"),
  afterPostponement: after("postponement"),
  beforeLossNoteReversal: before("lossNoteReversal"),
  beforeAdjustmentBan: before("adjustmentBan"),
  beforeMeiGuidance: before("meiGuidance"),
  meiGuidanceToWaiver: between("meiGuidance", "meiWaiver"),
  beforeSimplesObligation: before("simplesObligation"),
  beforeSimplesFields: before("simplesFields"),
  beforeIbsRefundBan: before("ntAugust2026"),
  beforeCbsRefundBan: before("cbsRefundBan"),
  testRates2025: between("testRates", "testYear"),
  /** Notas de 2027 depois do adiamento, com número na tabela oficial. */
  cbsRates2027: through("rates2027", "cbsTable2027"),
  afterCbsTable: after("cbsTable2027"),
  ibsRatesTransition: through("rates2027", "transitionYears"),
  /** NFS-e: a conferência cobre só a competência de 2026. */
  beforeNfseObligation: between("testYear", "nfseListedServices"),
  nfseCheckedObligation: through("nfseListedServices", "testYear"),
  nfseCheckedSpecificRegime: through("nfseSpecificRegimeServices", "testYear"),
} as const satisfies Record<string, ValidityPeriod>;

export type WindowId = keyof typeof WINDOWS;
export type EntryPeriodId = PeriodId | WindowId;

export function getPeriod(id: EntryPeriodId): ValidityPeriod {
  return id in WINDOWS ? WINDOWS[id as WindowId] : PERIODS[id as PeriodId];
}
