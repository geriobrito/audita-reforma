// Tabela cCredPres IBS/CBS — IT 2025.002 v1.70
// Arquivo gerado por packages/dados/scripts/import-official-tables.mjs — não editar manualmente.
import type { CredPresEntry } from "../types.js";

export const CRED_PRES_ENTRIES: readonly CredPresEntry[] = [
  {
    "code": "01",
    "description": "Crédito presumido da aquisição de bens e serviços de produtor rural e produtor rural integrado não contribuinte, observado o art. 168 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 168. O contribuinte de IBS e de CBS sujeito ao regime regular poderá apropriar créditos presumidos dos referidos tributos relativos às aquisições de bens e serviços de produtor rural ou de produtor rural integrado, não contribuintes, de que trata o art. 164 desta Lei Complementar.",
    "appropriatesViaInvoice": false,
    "appropriatesViaEvent": true,
    "deductsFromTotal": null,
    "appliesToCbs": true,
    "appliesToIbs": true,
    "requiresPaymentDeclaration": true,
    "cbsRateType": "Alíquota calculada e divulgada anualmente",
    "ibsRateType": "Alíquota calculada e divulgada anualmente",
    "cbsRateRule": "pAliqCalculadaCBS",
    "ibsRateRule": "pAliqCalculadaIBS",
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": null,
    "referencedClassTrib": "410014",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": true
    },
    "validity": {
      "cbs": {
        "start": "2027-01-01",
        "end": null
      },
      "ibs": {
        "start": "2027-01-01",
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "02",
    "description": "Crédito presumido da aquisição de serviço de transportador autônomo de carga pessoa física não contribuinte, observado o art. 169 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 169. O contribuinte de IBS e de CBS sujeito ao regime regular poderá apropriar créditos presumidos dos referidos tributos relativos às aquisições de serviço de transporte de carga de transportador autônomo pessoa física que não seja contribuinte dos referidos tributos ou que seja inscrito como MEI.",
    "appropriatesViaInvoice": false,
    "appropriatesViaEvent": true,
    "deductsFromTotal": null,
    "appliesToCbs": true,
    "appliesToIbs": true,
    "requiresPaymentDeclaration": true,
    "cbsRateType": "Alíquota calculada e divulgada anualmente",
    "ibsRateType": "Alíquota calculada e divulgada anualmente",
    "cbsRateRule": "pAliqCalculadaCBS",
    "ibsRateRule": "pAliqCalculadaIBS",
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": null,
    "referencedClassTrib": "410015",
    "documents": {
      "nfe": false,
      "nfce": false,
      "cte": true,
      "nfse": true
    },
    "validity": {
      "cbs": {
        "start": "2027-01-01",
        "end": null
      },
      "ibs": {
        "start": "2027-01-01",
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "03",
    "description": "Crédito presumido da aquisição de resíduos e demais materiais destinados à reciclagem, reutilização ou logística reversa adquiridos de pessoa física, cooperativa ou outra forma de organização popular, observado o art. 170 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 170. O contribuinte de IBS e de CBS sujeito ao regime regular poderá apropriar créditos presumidos dos referidos tributos relativos às aquisições de resíduos sólidos de coletores incentivados para utilização em processo de destinação final ambientalmente adequada.",
    "appropriatesViaInvoice": false,
    "appropriatesViaEvent": true,
    "deductsFromTotal": null,
    "appliesToCbs": true,
    "appliesToIbs": true,
    "requiresPaymentDeclaration": true,
    "cbsRateType": "Alíquota fixa",
    "ibsRateType": "Alíquota fixa",
    "cbsRateRule": "7.0000000000000007E-2",
    "ibsRateRule": "a) em 2029, 1,3% (um inteiro e três décimos por cento);\r\nb) em 2030, 2,6% (dois inteiros e seis décimos por cento);\r\nc) em 2031, 3,9% (três inteiros e nove décimos por cento);\r\nd) em 2032, 5,2% (cinco inteiros e dois décimos por cento);\r\ne) a partir de 2033, 13% (treze por cento);",
    "cbsFixedRateBps": 700,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": null,
    "referencedClassTrib": "410016",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": "2027-01-01",
        "end": null
      },
      "ibs": {
        "start": "2029-01-01",
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "04",
    "description": "Crédito presumido da aquisição de bens móveis usados de pessoa física não contribuinte para revenda, observado o art. 171 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 171. O contribuinte de IBS e de CBS sujeito ao regime regular poderá apropriar créditos presumidos dos referidos tributos relativos às aquisições, para revenda, de bem móvel usado de pessoa física que não seja contribuinte dos referidos tributos ou que seja inscrita como MEI.",
    "appropriatesViaInvoice": true,
    "appropriatesViaEvent": false,
    "deductsFromTotal": true,
    "appliesToCbs": true,
    "appliesToIbs": true,
    "requiresPaymentDeclaration": true,
    "cbsRateType": "Alíquota efetiva",
    "ibsRateType": "Alíquota efetiva",
    "cbsRateRule": "pAliqEfet",
    "ibsRateRule": "pAliqEfet",
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": null,
    "referencedClassTrib": "410017",
    "documents": {
      "nfe": true,
      "nfce": true,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": "2027-01-01",
        "end": null
      },
      "ibs": {
        "start": "2027-01-01",
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "05",
    "description": "Crédito presumido no regime automotivo, observado o art. 311 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 311. Em relação aos projetos habilitados à fruição dos benefícios estabelecidos pelo art. 11-C da Lei nº 9.440, de 14 de março de 1997, o crédito presumido de que trata o art. 309 desta Lei Complementar será calculado mediante a aplicação dos seguintes percentuais sobre o valor das vendas no mercado interno, em cada mês, dos produtos constantes nos projetos de que trata o art. 309, fabricados ou montados nos estabelecimentos incentivados:\r\nI - 11,60% (onze inteiros e sessenta centésimos por cento) até o 12º (décimo segundo) mês de fruição do benefício;\r\nII - 10% (dez inteiros por cento) do 13º (décimo terceiro) ao 48º (quadragésimo oitavo) mês de fruição do benefício;\r\nIII - 8,70% (oito inteiros e setenta centésimos por cento) do 49º (quadragésimo nono) ao 60º (sexagésimo) mês de fruição do benefício.",
    "appropriatesViaInvoice": true,
    "appropriatesViaEvent": false,
    "deductsFromTotal": null,
    "appliesToCbs": true,
    "appliesToIbs": false,
    "requiresPaymentDeclaration": false,
    "cbsRateType": "Alíquota fixa",
    "ibsRateType": null,
    "cbsRateRule": null,
    "ibsRateRule": null,
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": null,
    "referencedClassTrib": "Com incidência de CBS",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": "2027-01-01",
        "end": null
      },
      "ibs": {
        "start": null,
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "06",
    "description": "Crédito presumido no regime automotivo, observado o art. 312 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 312. Em relação aos projetos habilitados à fruição dos benefícios estabelecidos pelos arts. 1º a 4º da Lei nº 9.826, de 23 de agosto de 1999, o crédito presumido de que trata o art. 309 desta Lei Complementar corresponderá ao produto da multiplicação dos seguintes fatores:\r\nI - valor das vendas no mercado interno, em cada mês, dos produtos constantes nos projetos de que trata o art. 309 desta Lei Complementar, fabricados ou montados nos estabelecimentos incentivados;\r\nII - alíquotas do Imposto sobre Produtos Industrializados - IPI vigentes em 31 de dezembro de 2025, conforme a Tabela de Incidência do Imposto sobre Produtos Industrializados - Tipi, inclusive Notas Complementares, referentes aos produtos classificados nas posições 8702 a 8704;\r\nIII - fator de eficiência, que será o resultado do cálculo de 1 (um inteiro) diminuído da alíquota referida no inciso II, para cada posição na Tipi; e\r\nIV - fator multiplicador, que será de:\r\na) 32,00% (trinta e dois por cento) nos anos de 2027 e 2028;\r\nb) 25,60% (vinte e cinco inteiros e sessenta centésimos por cento) no ano de 2029;\r\nc) 19,20% (dezenove inteiros e vinte centésimos por cento) no ano de 2030;\r\nd) 12,80% (doze inteiros e oitenta centésimos por cento) no ano de 2031; e\r\ne) 6,40 % (seis inteiros e quarenta centésimos por cento) no ano de 2032.",
    "appropriatesViaInvoice": true,
    "appropriatesViaEvent": false,
    "deductsFromTotal": null,
    "appliesToCbs": true,
    "appliesToIbs": false,
    "requiresPaymentDeclaration": false,
    "cbsRateType": "Alíquota fixa",
    "ibsRateType": null,
    "cbsRateRule": null,
    "ibsRateRule": null,
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": null,
    "referencedClassTrib": "Com incidência de CBS",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": "2027-01-01",
        "end": null
      },
      "ibs": {
        "start": null,
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "07",
    "description": "Crédito presumido na aquisição por contribuinte na Zona Franca de Manaus, observado o art. 444 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 444. Fica concedido ao contribuinte habilitado na forma do art. 442 e sujeito ao regime regular ou ao Simples Nacional crédito presumido de IBS relativo à importação de bem material para revenda presencial na Zona Franca de Manaus.",
    "appropriatesViaInvoice": true,
    "appropriatesViaEvent": false,
    "deductsFromTotal": true,
    "appliesToCbs": false,
    "appliesToIbs": true,
    "requiresPaymentDeclaration": false,
    "cbsRateType": null,
    "ibsRateType": "Alíquota efetiva com redução",
    "cbsRateRule": null,
    "ibsRateRule": "pAliqEfet * 50%",
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": null,
    "referencedClassTrib": "Com incidência de IBS",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": null,
        "end": null
      },
      "ibs": {
        "start": "2027-01-01",
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "08",
    "description": "Crédito presumido na aquisição por contribuinte na Zona Franca de Manaus, observado o art. 447 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 447. Fica concedido ao contribuinte sujeito ao regime regular do IBS e habilitado nos termos do art. 442 desta Lei Complementar crédito presumido de IBS relativo à aquisição de bem material industrializado de origem nacional contemplado pela redução a zero da alíquota do IBS nos termos do art. 445 desta Lei Complementar.",
    "appropriatesViaInvoice": false,
    "appropriatesViaEvent": true,
    "deductsFromTotal": null,
    "appliesToCbs": false,
    "appliesToIbs": true,
    "requiresPaymentDeclaration": false,
    "cbsRateType": null,
    "ibsRateType": "Alíquota fixa",
    "cbsRateRule": null,
    "ibsRateRule": "I - 7,5% (sete inteiros e cinco décimos por cento), no caso de bens provenientes das regiões Sul e Sudeste, exceto do Estado do Espírito Santo; e \r\n\r\nII - 13,5% (treze inteiros e cinco décimos por cento), no caso de bens provenientes das regiões Norte, Nordeste e Centro-Oeste e do Estado do Espírito Santo.",
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": "Redução:\r\nI - 9/10 (nove décimos), em 2029;\r\nII - 8/10 (oito décimos), em 2030;\r\nIII - 7/10 (sete décimos), em 2031; e\r\nIV - 6/10 (seis décimos), em 2032.\r\n",
    "referencedClassTrib": "cClass de alíquota zero",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": null,
        "end": null
      },
      "ibs": {
        "start": "2029-01-01",
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "09",
    "description": "Crédito presumido na aquisição por contribuinte na Zona Franca de Manaus, observado o art. 449 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 449. Fica concedido à indústria incentivada na Zona Franca de Manaus, sujeita ao regime regular do IBS e da CBS, crédito presumido de IBS relativo à aquisição de bem intermediário produzido na referida área, desde que o bem esteja contemplado pela redução a zero de alíquota estabelecida pelo art. 448 desta Lei Complementar e seja utilizado para incorporação ou consumo na produção de bens finais.",
    "appropriatesViaInvoice": false,
    "appropriatesViaEvent": true,
    "deductsFromTotal": null,
    "appliesToCbs": false,
    "appliesToIbs": true,
    "requiresPaymentDeclaration": false,
    "cbsRateType": null,
    "ibsRateType": "Alíquota fixa",
    "cbsRateRule": null,
    "ibsRateRule": "7.4999999999999997E-2",
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": 750,
    "ibsTransitionReduction": "Redução:\r\nI - 9/10 (nove décimos), em 2029;\r\nII - 8/10 (oito décimos), em 2030;\r\nIII - 7/10 (sete décimos), em 2031; e\r\nIV - 6/10 (seis décimos), em 2032.\r\n",
    "referencedClassTrib": "cClass de alíquota zero",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": null,
        "end": null
      },
      "ibs": {
        "start": "2029-01-01",
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "10",
    "description": "Crédito presumido na aquisição por contribuinte na Zona Franca de Manaus, observado o art. 450 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 450. Ficam concedidos à indústria incentivada na Zona Franca de Manaus créditos presumidos de IBS e de CBS relativos à operação que destine ao território nacional, inclusive para a própria Zona Franca de Manaus, bem material produzido pela própria indústria incentivada na referida área nos termos do projeto econômico aprovado, exceto em relação às operações previstas no art. 447 desta Lei Complementar.",
    "appropriatesViaInvoice": true,
    "appropriatesViaEvent": false,
    "deductsFromTotal": null,
    "appliesToCbs": true,
    "appliesToIbs": false,
    "requiresPaymentDeclaration": false,
    "cbsRateType": "Alíquota fixa",
    "ibsRateType": null,
    "cbsRateRule": "I - 6% (seis por cento) na venda de produtos, nos termos do art. 454 desta Lei Complementar; ou \r\n\r\nII - 2% (dois por cento) nos demais casos.",
    "ibsRateRule": null,
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": null,
    "referencedClassTrib": "Com incidência de CBS",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": "2027-01-01",
        "end": null
      },
      "ibs": {
        "start": null,
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "11",
    "description": "Crédito presumido na aquisição por contribuinte na Área de Livre Comércio, observado o art. 462 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 462. Fica concedido ao contribuinte habilitado na forma do art. 460 e sujeito ao regime regular ou ao Simples Nacional crédito presumido de IBS relativo à importação de bem material para revenda presencial na Área de Livre Comércio.",
    "appropriatesViaInvoice": true,
    "appropriatesViaEvent": false,
    "deductsFromTotal": true,
    "appliesToCbs": false,
    "appliesToIbs": true,
    "requiresPaymentDeclaration": false,
    "cbsRateType": null,
    "ibsRateType": "Alíquota efetiva com redução",
    "cbsRateRule": null,
    "ibsRateRule": "pAliqEfet * 50%",
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": null,
    "referencedClassTrib": "Com incidência de IBS",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": null,
        "end": null
      },
      "ibs": {
        "start": "2027-01-01",
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "12",
    "description": "Crédito presumido na aquisição por contribuinte na Área de Livre Comércio, observado o art. 465 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 465. Fica concedido ao contribuinte sujeito ao regime regular do IBS e da CBS e habilitado na forma do art. 460 desta Lei Complementar crédito presumido de IBS relativo à aquisição de bem material industrializado de origem nacional contemplado pela redução a zero da alíquota do IBS nos termos do art. 463 desta Lei Complementar.",
    "appropriatesViaInvoice": false,
    "appropriatesViaEvent": true,
    "deductsFromTotal": null,
    "appliesToCbs": false,
    "appliesToIbs": true,
    "requiresPaymentDeclaration": false,
    "cbsRateType": null,
    "ibsRateType": "Alíquota fixa",
    "cbsRateRule": null,
    "ibsRateRule": "I - 7,5% (sete inteiros e cinco décimos por cento), no caso de bens provenientes das regiões Sul e Sudeste, exceto do Estado do Espírito Santo; e \r\n\r\nII - 13,5% (treze inteiros e cinco décimos por cento), no caso de bens provenientes das regiões Norte, Nordeste e Centro-Oeste e do Estado do Espírito Santo.",
    "cbsFixedRateBps": null,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": "Redução:\r\nI - 9/10 (nove décimos), em 2029;\r\nII - 8/10 (oito décimos), em 2030;\r\nIII - 7/10 (sete décimos), em 2031; e\r\nIV - 6/10 (seis décimos), em 2032.\r\n",
    "referencedClassTrib": "cClass de alíquota zero",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": null,
        "end": null
      },
      "ibs": {
        "start": "2029-01-01",
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  },
  {
    "code": "13",
    "description": "Crédito presumido na aquisição pela indústria na Área de Livre Comércio, observado o art. 467 da Lei Complementar nº 214, de 2025.",
    "lc214Reference": "Art. 467. Fica concedido à indústria sujeita ao regime regular de IBS e de CBS e habilitada na forma do inciso II do caput do art. 460 desta Lei Complementar créditos presumidos de CBS relativo à operação que destine ao território nacional bem material produzido pela própria indústria na referida área nos termos do projeto econômico aprovado.",
    "appropriatesViaInvoice": true,
    "appropriatesViaEvent": false,
    "deductsFromTotal": null,
    "appliesToCbs": true,
    "appliesToIbs": false,
    "requiresPaymentDeclaration": false,
    "cbsRateType": "Alíquota fixa",
    "ibsRateType": null,
    "cbsRateRule": "7.0000000000000007E-2",
    "ibsRateRule": null,
    "cbsFixedRateBps": 700,
    "ibsFixedRateBps": null,
    "ibsTransitionReduction": null,
    "referencedClassTrib": "Com incidência de CBS",
    "documents": {
      "nfe": true,
      "nfce": false,
      "cte": false,
      "nfse": false
    },
    "validity": {
      "cbs": {
        "start": "2027-01-01",
        "end": null
      },
      "ibs": {
        "start": null,
        "end": null
      }
    },
    "sourceId": "nfe-it-2025-002-v1.70-ccredpres"
  }
];
