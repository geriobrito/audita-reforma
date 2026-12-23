// Tabela de alíquotas da CBS — IT 2026.002 v1.00
// Arquivo gerado por packages/dados/scripts/import-official-tables.mjs — não editar manualmente.
import type { CbsRateEntry } from "../types.js";

export const CBS_RATE_ENTRIES: readonly CbsRateEntry[] = [
  {
    "year": 2026,
    "rateBps": 90,
    "rateText": "8.9999999999999993E-3",
    "validity": {
      "start": "2026-01-01",
      "end": "2026-12-31"
    },
    "sourceId": "nfe-it-2026-002-v1.00-pcbs"
  },
  {
    "year": 2027,
    "rateBps": null,
    "rateText": "aguarda legislação",
    "validity": {
      "start": "2027-01-01",
      "end": "2027-12-31"
    },
    "sourceId": "nfe-it-2026-002-v1.00-pcbs"
  }
];
