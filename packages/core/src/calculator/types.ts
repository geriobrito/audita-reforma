import type { IsoDate } from "@audita-reforma/dados";

export type CalculatorRegime =
  | "regular"
  /** Simples Nacional, com IBS e CBS no DAS. */
  | "simples"
  /** Simples Nacional acima do sublimite: IBS no regime regular e CBS no DAS. */
  | "simplesExcess"
  /** Simples Nacional que optou pelo regime regular do IBS e da CBS. */
  | "simplesRegular"
  | "mei";

export interface CalculatorInput {
  readonly date: IsoDate;
  readonly regime: CalculatorRegime;
  /** cClassTrib, com seis dígitos. O CST sai dele. */
  readonly classTribCode: string;
  /** Valor da operação, em centavos. */
  readonly operationCents: number;
  /** Soma dos valores que a lei deixa fora da base (LC 214/2025, art. 12, § 2º), em centavos. */
  readonly excludedCents: number;
}

/** Conta de um tributo. Percentuais na escala inteira 10^-4 (10_000 = 1%). */
export interface CalculatedTax {
  readonly nominalRateScale4: number;
  readonly reductionScale4: number;
  readonly effectiveRateScale4: number;
  readonly valueCents: number;
}

export interface CalculatedTaxes {
  readonly cbs: CalculatedTax;
  readonly ibsUf: CalculatedTax;
  readonly ibsMun: CalculatedTax;
  /** IBS estadual mais IBS municipal, já arredondados. */
  readonly ibsCents: number;
}

/** Por que a operação não foi calculada. */
export type NotCalculatedCause =
  /** Antes dos primeiros fatos geradores. */
  | "beforeLaw"
  /** O regime do contribuinte não usa a conta por operação. */
  | "regime"
  /** Código fora de vigência na data. */
  | "codeNotInForce"
  /** Código que a calculadora não cobre. */
  | "codeNotCovered"
  /** Ano sem alíquota oficial. */
  | "missingRate";

/**
 * Resposta da calculadora. As fontes usam o formato que splitLegalCitations transforma em link.
 */
export type CalculatorResult =
  | ({
      readonly status: "calculated";
      /** true quando a alíquota vem de orientação, sem lei que a confirme na data. */
      readonly isEstimate: boolean;
      readonly baseCents: number;
      /** Avisos que devem aparecer junto do valor. */
      readonly notices: readonly string[];
      readonly sources: readonly string[];
    } & CalculatedTaxes)
  | {
      /** Isenção, imunidade ou não incidência: não há IBS nem CBS a calcular. */
      readonly status: "untaxed";
      readonly reason: string;
      readonly sources: readonly string[];
    }
  | {
      readonly status: "notCalculated";
      readonly cause: NotCalculatedCause;
      readonly reason: string;
      readonly sources: readonly string[];
    }
  | {
      /** Entrada que precisa ser corrigida. */
      readonly status: "invalid";
      readonly field: keyof CalculatorInput;
      readonly reason: string;
    };

/** Motivo de não calcular, com a fonte. */
export interface Explanation {
  readonly reason: string;
  readonly sources: readonly string[];
}
