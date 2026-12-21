// Tabela CST IBS/CBS — IT 2025.002 v1.71
// Arquivo gerado por packages/dados/scripts/import-official-tables.mjs — não editar manualmente.
import type { CstEntry } from "../types.js";

export const CST_ENTRIES: readonly CstEntry[] = [
  {
    "code": "000",
    "description": "Tributação integral",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "010",
    "description": "Tributação com alíquotas uniformes",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "011",
    "description": "Tributação com alíquotas uniformes reduzidas",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": true,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "200",
    "description": "Alíquota reduzida",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": true,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "220",
    "description": "Alíquota fixa",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "221",
    "description": "Alíquota fixa proporcional",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "222",
    "description": "Redução de base de cálculo",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": true
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "400",
    "description": "Isenção",
    "flags": {
      "requiresTaxation": false,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "410",
    "description": "Imunidade e não incidência",
    "flags": {
      "requiresTaxation": false,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "510",
    "description": "Diferimento",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": false,
      "deferral": true,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "515",
    "description": "Diferimento com redução de alíquota",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": true,
      "deferral": true,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "550",
    "description": "Suspensão",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "620",
    "description": "Tributação monofásica",
    "flags": {
      "requiresTaxation": false,
      "monophasic": true,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "800",
    "description": "Transferência de crédito",
    "flags": {
      "requiresTaxation": false,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": true,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "810",
    "description": "Ajuste de IBS na ZFM",
    "flags": {
      "requiresTaxation": false,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": true,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "811",
    "description": "Ajustes",
    "flags": {
      "requiresTaxation": false,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": true,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "820",
    "description": "Tributação em documento específico",
    "flags": {
      "requiresTaxation": false,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  },
  {
    "code": "830",
    "description": "Exclusão de base de cálculo",
    "flags": {
      "requiresTaxation": true,
      "monophasic": false,
      "rateReduction": false,
      "deferral": false,
      "creditTransfer": false,
      "presumedCreditIbsZfm": false,
      "competenceAdjustment": false,
      "baseReduction": false
    },
    "validity": {
      "start": null,
      "end": null
    },
    "sourceId": "nfe-it-2025-002-v1.71-cst"
  }
];
