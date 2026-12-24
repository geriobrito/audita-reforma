import { isValidAtDate } from "@audita-reforma/dados";
import type { IsoDate, ValidityPeriod } from "@audita-reforma/dados";

/**
 * Bimestre em que a mudança de regime de 01/01/2027 está adiada. Fontes: Instrumento de Acordo e
 * Composição Judicial nas ADIs 8.053 e 8.071, cláusulas 1.2 a 1.6 e 2.2, homologado em 21/12/2026
 * pelo relator, com eficácia imediata, mas sujeito a referendo do plenário do STF.
 *
 * O adiamento é uma camada sobre as datas da lei e do Ato Conjunto nº 4/2026, que continuam nas
 * regras. Se o plenário não o confirmar, basta retirar esta camada.
 */
const POSTPONED_PERIOD: ValidityPeriod = { start: "2027-01-01", end: "2027-02-28" };

export function isInPostponedPeriod(issuedAt: IsoDate): boolean {
  return isValidAtDate(POSTPONED_PERIOD, issuedAt);
}

/** Complemento do motivo do aviso quando a obrigação começaria dentro do bimestre. */
export const POSTPONED_OBLIGATION_REASON =
  "está em discussão no STF (ADIs 8.053 e 8.071): o acordo homologado mantém até 28/02/2027 o regime vigente em 31/12/2026, mas ainda depende de referendo do plenário";

/** Texto provisório do aviso de alíquota, até o referendo e o ato da Receita Federal e do CGIBS. */
export const POSTPONED_RATES_MESSAGE =
  "Alíquota de IBS e CBS não conferida: o calendário de 2027 está em discussão no STF (ADIs 8.053 e 8.071). O acordo homologado adia a cobrança para 01/03/2027, mas ainda depende de referendo do plenário. A alíquota a destacar em janeiro e fevereiro aguarda ato da Receita Federal e do CGIBS, e a NT 2025.002 v1.62 manda aceitar até 28/02/2027 tanto as alíquotas de 2026 quanto as de 2027. Os valores foram calculados com as alíquotas informadas na nota.";
