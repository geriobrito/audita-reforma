function normalizeForCanonicalJson(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeForCanonicalJson(item));
  }

  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const normalized: Record<string, unknown> = {};

  for (const key of sortedKeys) {
    const entryValue = record[key];
    if (entryValue !== undefined) {
      normalized[key] = normalizeForCanonicalJson(entryValue);
    }
  }

  return normalized;
}

/**
 * Serialização JSON canônica determinística usada no cálculo de `datasetSha256`:
 * - Chaves de objetos ordenadas lexicograficamente (ordem UTF-16/ASCII via `Array.prototype.sort()`).
 * - Ordem dos elementos de arrays preservada (tabelas já ordenadas por `code`).
 * - JSON compacto sem espaços nem quebras de linha adicionais, codificado em UTF-8 sem BOM.
 */
export function canonicalStringify(value: unknown): string {
  return JSON.stringify(normalizeForCanonicalJson(value));
}
