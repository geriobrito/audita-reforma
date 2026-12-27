import { isValidAtDate } from "@audita-reforma/dados";
import type { IsoDate } from "@audita-reforma/dados";
import type { RegisteredPeriod } from "./types.js";

/**
 * Todas as datas usadas pelas regras, com a fonte de cada uma. Intervalos fechados: `start` e `end`
 * são o primeiro e o último dia. Uma data mudou? Muda aqui, com a fonte, e em nenhum outro lugar.
 *
 * O código lê estes períodos pelo nome. Quando a data oficial e a aplicada diferem, a entrada da
 * regra aponta os dois e cita a decisão registrada.
 */
export const PERIODS = {
  // Lei e atos conjuntos
  lawEffective: {
    start: "2026-01-01",
    end: null,
    basis: [{ source: "lc214", item: "art. 544, VI" }],
  },
  /** Fatos geradores de 2026: IBS de 0,1% e CBS de 0,9%. */
  testYear: {
    start: "2026-01-01",
    end: "2026-12-31",
    basis: [{ source: "lc214", item: "arts. 343, 346 e 348" }],
  },
  /** A NT aplica às notas de 2025, de preenchimento facultativo, as alíquotas de 2026. */
  testRates: {
    start: "2025-01-01",
    end: "2026-12-31",
    basis: [
      { source: "lc214", item: "arts. 343 e 346" },
      { source: "nt2025002", item: "regras UB18-10, UB37-10 e UB56-10" },
    ],
  },
  transitionYears: {
    start: "2027-01-01",
    end: "2028-12-31",
    basis: [{ source: "lc214", item: "arts. 344, 347, 372 e 473" }],
  },
  /** Exercício que a tabela oficial de alíquotas da CBS e a de redutor trazem em número. */
  cbsTable2027: {
    start: "2027-01-01",
    end: "2027-12-31",
    basis: [
      { source: "cbsRateTable", item: "linha de 2027" },
      { source: "senate61", item: "arts. 1º e 2º" },
    ],
  },
  /** Fim do ano de teste: alíquotas, redutor e destinação da compra governamental de 2027 em diante. */
  since2027: {
    start: "2027-01-01",
    end: null,
    basis: [{ source: "lc214", item: "arts. 344, 347, 372, 472 e 473" }],
  },
  /** NF-e, modelo 55, do regime regular. */
  nfeObligation: {
    start: "2026-08-03",
    end: null,
    basis: [{ source: "jointAct4", item: "art. 1º, I" }],
  },
  /** Emitente que não é contribuinte do ICMS. */
  nonIcmsObligation: {
    start: "2026-12-01",
    end: null,
    basis: [{ source: "jointAct4", item: "art. 1º, § 4º" }],
  },
  /** Importação de bens materiais, sem o adiamento do acordo do STF. */
  importObligation: {
    start: "2027-01-01",
    end: null,
    basis: [{ source: "jointAct4", item: "art. 1º, § 3º, com o inciso XIV" }],
  },
  /** Tributação monofásica de combustíveis, sem o adiamento do acordo do STF. */
  monophasicObligation: {
    start: "2027-01-01",
    end: null,
    basis: [{ source: "jointAct4", item: "art. 1º, § 2º" }],
  },
  /**
   * NF-e do optante pelo Simples Nacional sem regime regular de IBS e CBS. Vale por fato gerador, que a
   * nota não prova.
   */
  simplesObligation: {
    start: "2027-03-01",
    end: null,
    basis: [
      { source: "jointAct4", item: "art. 1º, caput e § 1º" },
      {
        source: "jointAct27",
        item: "nova redação do art. 1º, § 1º, do Ato nº 4",
      },
    ],
  },
  /**
   * Emissão de documento fiscal pela pessoa física contribuinte ou responsável e pelo produtor rural
   * pessoa física. O decreto trata da CBS, e a resolução, do IBS.
   */
  individualObligation: {
    start: "2027-01-01",
    end: null,
    basis: [
      { source: "decree12955", item: "art. 115, § 3º (incluído pelo Decreto nº 13.075/2026)" },
      { source: "cgibs13", item: "nova redação do art. 617, IV, da Resolução CGIBS nº 6/2026" },
    ],
  },
  /**
   * Dispensa de documento fiscal do nanoempreendedor sem regime regular. Depois dela, o Decreto nº
   * 13.140/2026, art. 1º, mantém a da CBS e condiciona a do IBS a manifestação do CGIBS.
   */
  nanoWaiver: {
    start: "2026-08-28",
    end: "2028-12-31",
    basis: [{ source: "jointAct6", item: "arts. 2º e 3º" }],
  },
  /** NFS-e dos serviços da lista da LC 116/2003, pela competência. */
  nfseListedServices: {
    start: "2026-10-01",
    end: null,
    basis: [{ source: "jointAct4", item: 'art. 1º, III, "d"' }],
  },
  /**
   * Casos dos regimes da DeRE em que a NFS-e é obrigatória: intermediação e assessoria sem outra
   * operação da DeRE e atendimento de correspondente bancário (decisão D7).
   */
  nfseSpecificRegimeServices: {
    start: "2026-12-14",
    end: null,
    basis: [{ source: "jointAct12", item: "arts. 26, I e II, e 208" }],
  },
  /** O MEI fica dispensado de destacar IBS e CBS. */
  meiWaiver: {
    start: "2027-01-01",
    end: null,
    basis: [{ source: "cgsn140", item: "art. 106, § 1º, V" }],
  },

  // Acordo do STF
  /**
   * Bimestre em que a mudança de 01/01/2027 está adiada. É uma camada sobre as datas da lei e do Ato
   * Conjunto nº 4/2026: se o plenário não referendar o acordo, basta retirá-la (decisão aberta G7).
   */
  postponement: {
    start: "2027-01-01",
    end: "2027-02-28",
    basis: [{ source: "stfAgreement", item: "cláusulas 1.2 a 1.6 e 2.2" }],
  },
  /** Primeiro período em que as alíquotas de 2027 são comparadas. */
  rates2027: {
    start: "2027-03-01",
    end: null,
    basis: [{ source: "stfAgreement", item: "cláusulas 1.2 e 2.2" }],
  },
  /** A SEFAZ aceita as alíquotas de 2026 e as de 2027. */
  rateAcceptance: {
    start: null,
    end: "2027-02-28",
    basis: [
      {
        source: "nt2025002",
        item: "cronograma, Observação 1; regras UB18-10 e UB37-10, exceção 4; UB56-20, exceção 7",
      },
    ],
  },

  // Publicação de orientações das notas técnicas
  /** Publicação da v1.60, que criou a regra UB12-05 (NF-e de ajuste sem IBSCBS). */
  adjustmentBan: {
    start: "2026-12-04",
    end: null,
    basis: [{ source: "nt2025002", item: "v1.60, regra UB12-05" }],
  },
  /** Publicação da v1.00, que manda o MEI não informar o grupo. */
  meiGuidance: {
    start: "2026-10-30",
    end: null,
    basis: [{ source: "nt2026005", item: "v1.00, item 2.3" }],
  },

  // Produção das regras de validação da NF-e
  ntGeneral: {
    start: "2025-11-10",
    end: null,
    basis: [{ source: "nt2025002", item: "cronograma, v1.30, regras em geral" }],
  },
  ntFebruary2026: {
    start: "2026-02-02",
    end: null,
    basis: [
      {
        source: "nt2025002",
        item: "cronograma, v1.30, regras listadas à parte",
      },
    ],
  },
  /** Traz as proibições de gDevTrib no IBS (UB24-10 e UB43-10) e a regra UB56-20. */
  ntAugust2026: {
    start: "2026-08-03",
    end: null,
    basis: [{ source: "nt2025002", item: "cronograma, v1.40" }],
  },
  /** Proibição de gDevTrib na CBS: a UB62-10 passou a alcançar a NF-e com a v1.61, imediata. */
  cbsRefundBan: {
    start: "2026-12-09",
    end: null,
    basis: [{ source: "nt2025002", item: "cronograma, v1.61, regra UB62-10" }],
  },
  /** Campos e rejeições do Simples Nacional. Conta a emissão: a rejeição atua na autorização. */
  simplesFields: {
    start: "2026-12-14",
    end: null,
    basis: [{ source: "nt2026005", item: "cronograma, v1.01" }],
  },
  /** A UB116-10 perde a exceção da nota de débito por perda em estoque (tpNFDebito 07). */
  lossNoteReversal: {
    start: "2027-03-22",
    end: null,
    basis: [{ source: "nt2025002", item: "cronograma, v1.60, regra UB116-10" }],
  },
  /** Data do cronograma. O texto da UB12-05 diz "implementação futura" (decisão G1). */
  ntApril2027: {
    start: "2027-04-26",
    end: null,
    basis: [
      {
        source: "nt2025002",
        item: "cronograma, v1.60, regras UB12-05, UB18-20 e UB37-20",
      },
    ],
  },
} as const satisfies Record<string, RegisteredPeriod>;

export type PeriodId = keyof typeof PERIODS;

/** A data está no período? Nota sem data não está em nenhum. */
export function isInPeriod(id: PeriodId, date: IsoDate | null): boolean {
  return date !== null && isValidAtDate(PERIODS[id], date);
}
