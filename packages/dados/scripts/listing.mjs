import { ALLOWED_SOURCE_ORIGIN } from "./sources.mjs";

const SECTION_MARKER = 'class="tituloSessao">';
const CURRENT_SECTION_TITLE = "Vigentes";
const MAX_TITLE_LENGTH = 160;

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };

function decodeEntities(text) {
  return text.replace(/&(?:#(\d{1,7})|([a-z]{2,6}));/gi, (entity, decimal, name) => {
    if (decimal === undefined) {
      return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
    }
    const codePoint = Number(decimal);
    return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
  });
}

/** Texto da página em uma linha, sem marcação HTML nem caracteres com efeito em Markdown. */
function toPlainTitle(html) {
  return decodeEntities(html.replace(/<[^<>]*>/g, " "))
    .replace(/[`<>[\]|@\\*_#]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TITLE_LENGTH);
}

/** Identificador do arquivo no endereço do Portal. A página às vezes traz espaço no lugar de "+". */
export function parseContentId(url) {
  const match = /exibirArquivo\.aspx\?conteudo=([^&"]+)/i.exec(decodeEntities(url));
  if (!match) {
    return null;
  }
  const id = match[1].replace(/%2b/gi, "+").replace(/%2f/gi, "/").replace(/%3d/gi, "=");
  const normalized = id.trim().replace(/ /g, "+");
  return /^[A-Za-z0-9+/]+=*$/.test(normalized) ? normalized : null;
}

/** Arquivos da seção "Vigentes" da página Documentos > Diversos do Portal da NF-e. */
export function parseCurrentFiles(html) {
  const sections = html.split(SECTION_MARKER).slice(1);
  const current = sections.find((section) => section.trimStart().startsWith(CURRENT_SECTION_TITLE));
  if (current === undefined) {
    throw new Error(`Seção "${CURRENT_SECTION_TITLE}" não encontrada na listagem do Portal.`);
  }

  const files = [];
  for (const chunk of current.split(/<a\s/i).slice(1)) {
    const tagEnd = chunk.indexOf(">");
    const linkEnd = chunk.indexOf("</a>");
    const id = parseContentId(chunk.slice(0, Math.max(tagEnd, 0)));
    if (id !== null && linkEnd > tagEnd) {
      files.push({ id, title: toPlainTitle(chunk.slice(tagEnd + 1, linkEnd)) });
    }
  }
  if (files.length === 0) {
    throw new Error("Nenhum arquivo vigente encontrado na listagem do Portal.");
  }
  return files;
}

/**
 * Compara o catálogo com a listagem. O Portal publica cada versão em um endereço novo e move a
 * anterior para "Vigência expirada": arquivo do catálogo fora de "Vigentes" foi substituído.
 */
export function compareCatalogWithListing(workbooks, currentFiles) {
  const currentIds = new Set(currentFiles.map((file) => file.id));
  const catalogIds = new Set(workbooks.map((workbook) => parseContentId(workbook.sourceUrl)));
  const outdated = workbooks.filter((workbook) => !currentIds.has(parseContentId(workbook.sourceUrl)));
  const uncatalogued = currentFiles.filter(
    (file) => !catalogIds.has(file.id) && /\b(?:IBS|CBS)\b/.test(file.title),
  );
  const newRateTables = uncatalogued.filter((file) => /al[ií]quota/i.test(file.title));
  return {
    outdated,
    uncatalogued,
    hasNews: outdated.length > 0 || newRateTables.length > 0,
  };
}

export function formatListingReport({ outdated, uncatalogued }, listingUrl) {
  const lines = [
    "O Portal Nacional da NF-e publicou tabela de IBS/CBS que ainda não está no catálogo. **Nenhum dado foi alterado.**",
    "",
    "### Arquivos do catálogo que saíram de \"Vigentes\"",
    "",
    ...(outdated.length > 0
      ? outdated.map(
          (workbook) =>
            `- ${Object.keys(workbook.tables)
              .map((table) => `\`${table}\``)
              .join(", ")}: ${workbook.filename} (${workbook.documentVersion}, publicada em ${workbook.publishedAt})`,
        )
      : ["- Nenhum."]),
    "",
    "### Arquivos vigentes de IBS/CBS fora do catálogo",
    "",
    ...(uncatalogued.length > 0
      ? uncatalogued.map(
          (file) =>
            `- ${file.title}: ${ALLOWED_SOURCE_ORIGIN}portal/exibirArquivo.aspx?conteudo=${file.id}`,
        )
      : ["- Nenhum."]),
    "",
    "### O que fazer",
    "",
    `1. Abra a listagem oficial: ${listingUrl}`,
    "2. Confira a versão nova e atualize `packages/dados/scripts/sources.mjs` (endereço, versão, data, nome do arquivo e aba).",
    "3. Rode `npm run sync:dados` e abra um pull request.",
    "4. Depois do merge, feche esta issue. Enquanto estiver aberta, o robô só atualiza o texto dela.",
    "",
  ];
  return lines.join("\n");
}
