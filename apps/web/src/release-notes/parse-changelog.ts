/** Trecho de texto de um item: comum, em negrito ou em código. */
export interface ReleaseNotePart {
  readonly kind: "text" | "strong" | "code";
  readonly text: string;
}

export interface ReleaseNote {
  readonly version: string;
  /** Data da versão, em YYYY-MM-DD. */
  readonly date: string;
  readonly items: readonly (readonly ReleaseNotePart[])[];
}

/** Título da seção do CHANGELOG escrita para o contador, a única que o site mostra. */
export const SUMMARY_HEADING = "Para quem confere notas";

const VERSION_HEADING_REGEX = /^## \[(\d+\.\d+\.\d+)\] — (\d{4}-\d{2}-\d{2}|A publicar)$/;
const UNRELEASED_HEADING = "## [Não publicado]";
const PART_REGEX = /\*\*([^*`]+)\*\*|`([^`]+)`/g;
/** Marcação que o site não interpreta: melhor parar o build do que publicar o símbolo cru. */
const UNSUPPORTED_MARKUP_REGEX = /[*`[\]<>\\]|:\/\/|__/;

function fail(lineIndex: number, message: string): never {
  throw new Error(`CHANGELOG.md, linha ${lineIndex + 1}: ${message}`);
}

function isCalendarDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function parseInline(source: string, lineIndex: number): readonly ReleaseNotePart[] {
  const parts: ReleaseNotePart[] = [];
  const pushText = (text: string) => {
    if (UNSUPPORTED_MARKUP_REGEX.test(text)) {
      fail(lineIndex, `use só texto, **negrito** e \`código\` em "${SUMMARY_HEADING}".`);
    }
    if (text.length > 0) {
      parts.push({ kind: "text", text });
    }
  };

  let end = 0;
  for (const match of source.matchAll(PART_REGEX)) {
    pushText(source.slice(end, match.index));
    parts.push(
      match[1] !== undefined
        ? { kind: "strong", text: match[1] }
        : { kind: "code", text: match[2] ?? "" },
    );
    end = match.index + match[0].length;
  }
  pushText(source.slice(end));
  return parts;
}

/**
 * Extrai do CHANGELOG as versões com data e o resumo de cada uma, na ordem do arquivo.
 * Versão sem resumo, marcação não prevista ou título fora do padrão geram erro com a linha.
 */
export function parseReleaseNotes(changelog: string): readonly ReleaseNote[] {
  const lines = changelog.split(/\r?\n/);
  const notes: ReleaseNote[] = [];

  let index = 0;
  while (index < lines.length) {
    const heading = lines[index] ?? "";
    const headingIndex = index;
    index += 1;
    if (!heading.startsWith("## ") || heading === UNRELEASED_HEADING) {
      continue;
    }

    const match = VERSION_HEADING_REGEX.exec(heading);
    const version = match?.[1];
    const date = match?.[2];
    if (version === undefined || date === undefined) {
      fail(headingIndex, 'título de versão fora do padrão "## [0.0.0] — AAAA-MM-DD".');
    }
    if (date === "A publicar") {
      continue;
    }
    if (!isCalendarDate(date)) {
      fail(headingIndex, `a data ${date} não existe no calendário.`);
    }
    if (notes.some((note) => note.version === version)) {
      fail(headingIndex, `a versão ${version} aparece mais de uma vez.`);
    }

    const items: (readonly ReleaseNotePart[])[] = [];
    let isSummary = false;
    for (; index < lines.length && !lines[index]?.startsWith("## "); index += 1) {
      const line = lines[index] ?? "";
      if (line.startsWith("### ")) {
        isSummary = line === `### ${SUMMARY_HEADING}`;
      } else if (isSummary && line.trim() !== "") {
        if (!line.startsWith("- ")) {
          fail(index, `"${SUMMARY_HEADING}" aceita só uma lista simples, com um item por linha.`);
        }
        items.push(parseInline(line.slice(2).trim(), index));
      }
    }
    if (items.length === 0) {
      fail(headingIndex, `falta a seção "${SUMMARY_HEADING}" na versão ${version}.`);
    }
    notes.push({ version, date, items });
  }

  if (notes.length === 0) {
    throw new Error("CHANGELOG.md: nenhuma versão com data foi encontrada.");
  }
  return notes;
}
