// Tabela de alíquotas da CBS — IT 2026.002 v2.00
// Arquivo gerado por packages/dados/scripts/import-official-tables.mjs — não editar manualmente.
import type { CbsRateEntry } from "../types.js";

export const CBS_RATE_ENTRIES: readonly CbsRateEntry[] = [
  {
    "year": 2026,
    "rateBps": 90,
    "rateText": "8.9999999999999993E-3",
    "legalBasis": "art. 346 da LC 214/25",
    "sourceUpdatedAt": null,
    "validity": {
      "start": "2026-01-01",
      "end": "2026-12-31"
    },
    "sourceId": "nfe-it-2026-002-v2.00-pcbs"
  },
  {
    "year": 2027,
    "rateBps": 1040,
    "rateText": "0.104",
    "legalBasis": "Resolução nº 61/2026 do Senado Federal(DOU 11/12/2026), que definiu a alíquota 10,5% e aplicação sobre essa alíquota a redução de 0,1 (um décimo) ponto percentual referente ao IBS (0,05% dos Municípios e 0,05% para UFs) nos termos do art. 347 da LC 214/25.",
    "sourceUpdatedAt": "2026-12-15",
    "validity": {
      "start": "2027-01-01",
      "end": "2027-12-31"
    },
    "sourceId": "nfe-it-2026-002-v2.00-pcbs"
  }
];
