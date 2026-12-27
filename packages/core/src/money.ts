import { XmlParseError } from "./errors.js";

/** Escala 10^-4 de percentual: 100% = 1_000_000, 1% = 10_000, 1 bps = 100, 0,0001% = 1. */
export const RATE_SCALE4_ONE_HUNDRED_PERCENT = 1_000_000;
export const RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT = 1_000_000n;

/**
 * Limite máximo exato do tipo XSD TDec1302RTC (13 dígitos inteiros + 2 decimais = R$ 9.999.999.999.999,99),
 * estritamente menor que Number.MAX_SAFE_INTEGER (9.007.199.254.740.991).
 */
export const MAX_MONEY_CENTS = 999_999_999_999_999;
const MAX_MONEY_CENTS_BIGINT = BigInt(MAX_MONEY_CENTS);

/**
 * Calcula o tamanho em bytes UTF-8 de uma string sem depender de Buffer ou TextEncoder,
 * mantendo @audita-reforma/core 100% puro e isomórfico.
 */
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Converte string decimal monetária (TDec1302RTC: até 13 dígitos inteiros e até 2 decimais,
 * não negativa) em centavos inteiros exatos sem usar float.
 */
export function parseMoneyToCents(raw: string, fieldLabel: string): number {
  const trimmed = raw.trim();
  const match = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) {
    throw new XmlParseError(
      "XML_INVALID_NUMBER",
      `Valor monetário inválido no campo ${fieldLabel}.`,
    );
  }

  const intPart = BigInt(match[1] ?? "0");
  const fracPart = BigInt((match[2] ?? "").padEnd(2, "0"));
  const cents = intPart * 100n + fracPart;

  if (cents < 0n || cents > MAX_MONEY_CENTS_BIGINT) {
    throw new XmlParseError(
      "XML_INVALID_NUMBER",
      `Valor monetário fora do limite seguro no campo ${fieldLabel}.`,
    );
  }

  return Number(cents);
}

/**
 * Converte percentual decimal (TDec_0302_04RTC: 0 a 100%, até 4 casas decimais) em
 * inteiro na escala 10^-4 de percentual (0 a 1_000_000; 1% = 10_000; 1 bps = 100).
 */
export function parseRateToScale4(raw: string, fieldLabel: string): number {
  const trimmed = raw.trim();
  const match = /^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(trimmed);
  if (!match) {
    throw new XmlParseError(
      "XML_INVALID_NUMBER",
      `Percentual ou alíquota inválida no campo ${fieldLabel}.`,
    );
  }

  const intPart = BigInt(match[1] ?? "0");
  const fracPart = BigInt((match[2] ?? "").padEnd(4, "0"));
  const scaled = intPart * 10_000n + fracPart;

  if (scaled < 0n || scaled > RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT) {
    throw new XmlParseError(
      "XML_INVALID_NUMBER",
      `Percentual fora da faixa permitida (0% a 100%) no campo ${fieldLabel}.`,
    );
  }

  return Number(scaled);
}

/**
 * Converte pontos-base inteiros (bps, 100 = 1%) para a escala inteira de 4 casas (10_000 = 1%).
 */
export function bpsToScale4(bps: number): number {
  if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) {
    throw new RangeError(`Valor em bps fora do intervalo 0..10000: ${bps}`);
  }
  return bps * 100;
}

/**
 * Arredondamento matemático padrão (half-up) sobre divisão inteira de BigInt positivos/não negativos.
 */
export function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new RangeError("Denominador deve ser positivo.");
  }
  if (numerator >= 0n) {
    return (numerator * 2n + denominator) / (denominator * 2n);
  }
  return -((-numerator * 2n + denominator) / (denominator * 2n));
}

/**
 * Arredondamento que leva o empate para o algarismo par, como faz a calculadora aberta da Receita
 * Federal. Só a calculadora usa: o auditor continua com roundHalfUpDiv.
 */
export function roundHalfEvenDiv(numerator: bigint, denominator: bigint): bigint {
  if (numerator < 0n || denominator <= 0n) {
    throw new RangeError("Numerador não pode ser negativo e denominador deve ser positivo.");
  }
  const quotient = numerator / denominator;
  const twiceRemainder = (numerator % denominator) * 2n;
  const roundsUp =
    twiceRemainder > denominator || (twiceRemainder === denominator && quotient % 2n === 1n);
  return roundsUp ? quotient + 1n : quotient;
}

/**
 * Recalcula a alíquota efetiva em escala 10^-4 de percentual com arredondamento na 4ª casa:
 * - Sem compra governamental: nominal × (1 − pRedAliq / 100)
 * - Com compra governamental: nominal × (1 − pRedAliq / 100) × (1 − pRedutor / 100)
 */
export function calculateEffectiveRateScale4(
  nominalRateScale4: number,
  reductionRateScale4: number,
  govPurchaseReductionScale4 = 0,
): number {
  const nominal = BigInt(nominalRateScale4);
  const redFactor = RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT - BigInt(reductionRateScale4);

  if (govPurchaseReductionScale4 === 0) {
    return Number(
      roundHalfUpDiv(nominal * redFactor, RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT),
    );
  }

  const govFactor =
    RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT - BigInt(govPurchaseReductionScale4);
  const denominator =
    RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT * RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT;
  return Number(roundHalfUpDiv(nominal * redFactor * govFactor, denominator));
}

/**
 * Calcula o valor esperado do tributo em centavos inteiros usando BigInt:
 *   bruto = roundHalfUp((vBC - vRedBC) × alíquotaEfetiva / 100%)
 *   esperado = bruto - vDif - vDevTrib
 */
export function calculateExpectedTaxCents(params: {
  readonly baseCents: number;
  readonly baseReductionCents: number;
  readonly effectiveRateScale4: number;
  readonly deferralCents: number;
  readonly refundCents: number;
}): number {
  const netBase = BigInt(params.baseCents) - BigInt(params.baseReductionCents);
  const effectiveBase = netBase > 0n ? netBase : 0n;
  const gross = roundHalfUpDiv(
    effectiveBase * BigInt(params.effectiveRateScale4),
    RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT,
  );
  const net = gross - BigInt(params.deferralCents) - BigInt(params.refundCents);
  return Number(net);
}

/** Recalcula vDif em centavos inteiros: vBC × alíquota × pDif, com um único arredondamento. */
export function calculateDeferralCents(
  baseCents: number,
  rateScale4: number,
  deferralRateScale4: number,
): number {
  return Number(
    roundHalfUpDiv(
      BigInt(baseCents) * BigInt(rateScale4) * BigInt(deferralRateScale4),
      RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT * RATE_SCALE4_ONE_HUNDRED_PERCENT_BIGINT,
    ),
  );
}

/**
 * Soma exata de centavos via BigInt, verificando estouro do limite seguro.
 */
export function sumCentsSafe(values: readonly number[], fieldLabel: string): number {
  let total = 0n;
  for (const value of values) {
    total += BigInt(value);
  }
  if (total < 0n || total > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new XmlParseError(
      "XML_INVALID_NUMBER",
      `Somatório monetário fora do limite seguro no campo ${fieldLabel}.`,
    );
  }
  return Number(total);
}

/**
 * Formata centavos inteiros em padrão monetário brasileiro (ex.: 150 -> "R$ 1,50").
 */
export function formatCentsBrl(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const reais = Math.trunc(abs / 100);
  const centavos = String(abs % 100).padStart(2, "0");
  const reaisFormatted = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}R$ ${reaisFormatted},${centavos}`;
}

/**
 * Formata taxa na escala inteira 10^-4 em percentual brasileiro com 4 casas (ex.: 9000 -> "0,9000%").
 */
export function formatRateScale4Percent(rateScale4: number): string {
  const intPart = Math.trunc(rateScale4 / 10_000);
  const fracPart = String(Math.abs(rateScale4) % 10_000).padStart(4, "0");
  return `${intPart},${fracPart}%`;
}
