import { BlockedDownloadError, isOfficialUrl } from "./download.mjs";
import { sha256Buffer } from "./parsers.mjs";
import { ALLOWED_SOURCE_ORIGIN, OFFICIAL_LISTING_URL } from "./sources.mjs";

const SECTION_MARKER = 'class="tituloSessao">';
const CURRENT_SECTION_TITLE = "Vigentes";
const MAX_TITLE_LENGTH = 160;
const MAX_URL_LENGTH = 300;
/** Teto de arquivos novos baixados por execução, para o relatório caber no tempo do job. */
const MAX_INSPECTED_FILES = 10;
const IBS_CBS_TITLE = /\b(?:IBS|CBS)\b/;

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };

export function decodeEntities(text) {
  return text.replace(/&(?:#(\d{1,7})|([a-z]{2,6}));/gi, (entity, decimal, name) => {
    if (decimal === undefined) {
      return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
    }
    const codePoint = Number(decimal);
    return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
  });
}

/** Texto da página em uma linha, sem marcação HTML nem caracteres com efeito em Markdown. */
export function toPlainTitle(html) {
  return decodeEntities(html.replace(/<[^<>]*>/g, " "))
    .replace(/[`<>[\]|@\\*_#]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TITLE_LENGTH);
}

/** Endereço completo de um link da listagem, ou null quando não é um endereço da web. */
function resolveLink(href) {
  const decoded = decodeEntities(href).trim();
  if (!URL.canParse(decoded, OFFICIAL_LISTING_URL)) {
    return null;
  }
  const url = new URL(decoded, OFFICIAL_LISTING_URL);
  return ["https:", "http:"].includes(url.protocol) ? url : null;
}

/**
 * Identificador do arquivo no endereço do Portal, ou null para link de outro domínio. A página às
 * vezes traz espaço no lugar de "+", e a leitura da consulta devolve os dois como espaço.
 */
export function parseContentId(href) {
  const url = resolveLink(href);
  if (url === null || !isOfficialUrl(url.href) || !/\/exibirArquivo\.aspx$/i.test(url.pathname)) {
    return null;
  }
  const id = (url.searchParams.get("conteudo") ?? "").trim().replace(/ /g, "+");
  return /^[A-Za-z0-9+/]+=*$/.test(id) ? id : null;
}

/** Links da seção "Vigentes" da página Documentos > Diversos do Portal da NF-e. */
function parseCurrentLinks(html) {
  const sections = html.split(SECTION_MARKER).slice(1);
  const current = sections.find((section) => section.trimStart().startsWith(CURRENT_SECTION_TITLE));
  if (current === undefined) {
    throw new Error(`Seção "${CURRENT_SECTION_TITLE}" não encontrada na listagem do Portal.`);
  }

  const links = [];
  for (const chunk of current.split(/<a\s/i).slice(1)) {
    const tagEnd = chunk.indexOf(">");
    const linkEnd = chunk.search(/<\/a>/i);
    const href = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(chunk.slice(0, Math.max(tagEnd, 0)));
    if (href !== null && linkEnd > tagEnd) {
      links.push({
        href: href[1] ?? href[2] ?? "",
        title: toPlainTitle(chunk.slice(tagEnd + 1, linkEnd)),
      });
    }
  }
  return links;
}

/** Arquivos do domínio oficial na seção "Vigentes". */
export function parseCurrentFiles(html) {
  const files = parseCurrentLinks(html)
    .map(({ href, title }) => ({ id: parseContentId(href), title }))
    .filter((file) => file.id !== null);
  if (files.length === 0) {
    throw new Error("Nenhum arquivo vigente encontrado na listagem do Portal.");
  }
  return files;
}

/**
 * Links de "Vigentes" que citam IBS ou CBS no título e saem do domínio oficial. Servem só para
 * aviso: o robô nunca os abre.
 */
export function parseExternalLinks(html) {
  return parseCurrentLinks(html)
    .map(({ href, title }) => ({ url: resolveLink(href)?.href ?? null, title }))
    .filter(
      ({ url, title }) => url !== null && !isOfficialUrl(url) && IBS_CBS_TITLE.test(title),
    );
}

/**
 * Compara o catálogo com a listagem. O Portal publica cada versão em um endereço novo e move a
 * anterior para "Vigência expirada": arquivo do catálogo fora de "Vigentes" foi substituído.
 */
export function compareCatalogWithListing(workbooks, currentFiles, externalLinks = []) {
  const currentIds = new Set(currentFiles.map((file) => file.id));
  const catalogIds = new Set(workbooks.map((workbook) => parseContentId(workbook.sourceUrl)));
  const outdated = workbooks.filter((workbook) => !currentIds.has(parseContentId(workbook.sourceUrl)));
  const uncatalogued = currentFiles.filter(
    (file) => !catalogIds.has(file.id) && IBS_CBS_TITLE.test(file.title),
  );
  const newRateTables = uncatalogued.filter((file) => /al[ií]quota/i.test(file.title));
  return {
    outdated,
    uncatalogued,
    externalLinks,
    hasNews: outdated.length > 0 || newRateTables.length > 0 || externalLinks.length > 0,
  };
}

function buildOfficialFileUrl(id) {
  return `${ALLOWED_SOURCE_ORIGIN}portal/exibirArquivo.aspx?conteudo=${id}`;
}

/**
 * Baixa os arquivos novos do domínio oficial só para informar tamanho e SHA-256: nada é aberto nem
 * gravado. Falha em um arquivo entra no relatório e não impede o aviso.
 */
export async function inspectNewFiles(files, downloadFn) {
  const inspected = [];
  for (const [index, file] of files.entries()) {
    if (index >= MAX_INSPECTED_FILES) {
      inspected.push({ ...file, inspection: "não baixado: passou do limite de arquivos por execução" });
      continue;
    }
    try {
      const content = await downloadFn(buildOfficialFileUrl(file.id));
      inspected.push({
        ...file,
        inspection: `${content.length} bytes, SHA-256 \`${sha256Buffer(content)}\``,
      });
    } catch (error) {
      const isBlocked = error instanceof BlockedDownloadError;
      inspected.push({
        ...file,
        inspection: isBlocked
          ? "**download recusado:** o arquivo passa do limite de tamanho ou leva a outro domínio"
          : "não foi possível baixar nesta execução",
      });
    }
  }
  return inspected;
}

/** Aviso de links externos, para a issue e para o PR do robô; vazio quando não há nenhum. */
export function formatExternalLinks(externalLinks) {
  if (externalLinks.length === 0) {
    return [];
  }
  return [
    "### Links de IBS/CBS fora do domínio oficial",
    "",
    `A listagem do Portal aponta para fora de ${ALLOWED_SOURCE_ORIGIN}. **O robô não abriu nem baixou estes endereços:** confira antes de acessar.`,
    "",
    // Em código, o endereço não vira link nem menção; a crase é a única forma de sair dele.
    ...externalLinks.map(
      ({ url, title }) => `- ${title}: \`${url.replace(/[`\s]/g, "").slice(0, MAX_URL_LENGTH)}\``,
    ),
    "",
  ];
}

export function formatListingReport({ outdated, uncatalogued, externalLinks }, listingUrl) {
  const lines = [
    "A listagem do Portal Nacional da NF-e traz tabela de IBS/CBS que ainda não está no catálogo. **Nenhum dado foi alterado.**",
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
            `- ${file.title}: ${buildOfficialFileUrl(file.id)}${file.inspection ? ` (${file.inspection})` : ""}`,
        )
      : ["- Nenhum."]),
    "",
    ...formatExternalLinks(externalLinks),
    "### O que fazer",
    "",
    `1. Abra a listagem oficial: ${listingUrl}`,
    "2. Baixe a versão nova, compare o SHA-256 com o informado acima e atualize `packages/dados/scripts/sources.mjs` (endereço, versão, data, nome do arquivo e aba).",
    "3. Rode `npm run sync:dados` e abra um pull request.",
    "4. Depois do merge, feche esta issue. Enquanto estiver aberta, o robô só atualiza o texto dela.",
    "",
  ];
  return lines.join("\n");
}
