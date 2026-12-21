import type { IsoDate, ValidityPeriod } from "./types.js";

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Avalia se um código está vigente em `isoDate` (YYYY-MM-DD).
 *
 * Semântica oficial das tabelas DF-e (IT 2025.002 / NT 2025.002):
 * intervalo fechado `[start, end]`, em que tanto `dIniVig` (`start`) quanto
 * `dFimVig` (`end`) são inclusivos. A partir do dia seguinte a `end` (`date > end`),
 * o código está fora de vigência.
 *
 * Exemplo real da tabela v1.71: códigos `220001`–`220003` possuem
 * `start = "2026-01-01"` e `end = "2026-01-01"` — vigentes apenas em `2026-01-01`
 * e encerrados a partir de `2026-01-02`.
 */
export function isValidAtDate(validity: ValidityPeriod, isoDate: IsoDate): boolean {
  if (!ISO_DATE_PATTERN.test(isoDate)) {
    throw new RangeError(`Data ISO inválida (esperado YYYY-MM-DD): ${isoDate}`);
  }

  if (validity.start !== null && isoDate < validity.start) {
    return false;
  }

  if (validity.end !== null && isoDate > validity.end) {
    return false;
  }

  return true;
}
