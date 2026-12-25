/** Assuntos da reforma do consumo. O resto (CFOP, municípios, meios de pagamento) fica no resumo. */
const REFORM_TERMS = [
  /\b(?:ibs|cbs|cgibs|rtc)\b/,
  /\bcclass\w*|\bccredpres\b/,
  /\bimposto seletivo\b|\breforma tributaria\b|\bsimples nacional\b/,
  /\bsplit payment\b|\bcreditos? presumidos?\b|\bclassificacao tributaria\b|\bcompras? governamenta(?:l|is)\b/,
];

/** Mudança de data de qualquer nota técnica interessa: o Portal a anuncia só nos Avisos. */
const SCHEDULE_TERMS = [
  /\bcronograma\b|\badiament|\badiad|\bprorrog|\bprazos?\b/,
  /\bdatas? d[aeo]s? (?:implantacao|homologacao|producao|vigencia|inicio)\b/,
];

function matches(patterns, texts) {
  const text = texts
    .join(" ")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return patterns.some((pattern) => pattern.test(text));
}

export function isReformRelated(...texts) {
  return matches(REFORM_TERMS, texts);
}

export function isRelatedNotice({ title, text }) {
  return matches([...REFORM_TERMS, ...SCHEDULE_TERMS], [title, text]);
}

/**
 * Número e versão escritos no texto, como em "Nota Técnica 2025.002 v1.62" ou "IT 2025.002.v.1.80".
 * O Portal não segue um padrão único; o que faltar volta null.
 */
export function parseDocument(text) {
  const match =
    /(?<!\d)(20\d{2})[._](\d{3})(?!\d)(?:[\s._-]*v?[\s._-]*(\d{1,2})[._](\d{1,2})([a-z])?(?![\d/a-z]))?/i.exec(
      text,
    );
  if (match === null) {
    return { number: null, version: null };
  }
  const [, year, sequence, major, minor, letter = ""] = match;
  return {
    number: `${year}.${sequence}`,
    version: major === undefined ? null : `${Number(major)}.${minor}${letter.toLowerCase()}`,
  };
}

/** Data de "Publicada em 24/12/2026" no formato ISO, ou null. */
export function parsePublished(text) {
  const match = /\bpublicad[oa] em (\d{2})\/(\d{2})\/(\d{4})\b/i.exec(text);
  return match === null ? null : `${match[3]}-${match[2]}-${match[1]}`;
}

/** Compara versões como "1.9" e "1.10a": número a número e, por último, a letra. */
export function compareVersions(a, b) {
  const [first, second] = [a, b].map((version) => /^(\d+)\.(\d+)([a-z]?)$/.exec(version));
  return (
    Number(first[1]) - Number(second[1]) ||
    Number(first[2]) - Number(second[2]) ||
    first[3].localeCompare(second[3])
  );
}

/** Maior versão do mesmo documento anterior à informada, ou null quando não há nenhuma. */
export function findPreviousVersion({ number, version }, titles) {
  if (number === null || version === null) {
    return null;
  }
  const previous = titles
    .map(parseDocument)
    .filter((item) => item.number === number && item.version !== null)
    .map((item) => item.version)
    .filter((item) => compareVersions(item, version) < 0)
    .sort(compareVersions);
  return previous.at(-1) ?? null;
}
