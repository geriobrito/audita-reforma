import { sha256Buffer } from "../parsers.mjs";
import { UnexpectedFormatError } from "../robot/fetcher.mjs";
import { decodeEntities, toPlainTitle } from "../robot/text.mjs";
import { PORTAL_URL, isAllowedUrl } from "./sources.mjs";

const CONTENT_START = 'id="conteudoDinamico"';
const CONTENT_END = 'id="rodape"';
const SECTION_MARKER = 'class="tituloSessao">';
const MAX_LINE_LENGTH = 400;
/** O texto que acompanha o título só serve para reconhecer o assunto e a versão. */
const MAX_DESCRIPTION_LENGTH = 2_000;

/** Parte da página entre dois marcadores. Sem eles, a página mudou: é falha, e não lista vazia. */
function cutContent(html, start, end) {
  const from = html.indexOf(start);
  const to = from === -1 ? -1 : html.indexOf(end, from);
  if (to === -1) {
    throw new UnexpectedFormatError("a página não tem o conteúdo esperado");
  }
  // O marcador final fica dentro de uma tag: o começo dela não é texto.
  return html.slice(from + start.length, to).replace(/<[^<>]*$/, "");
}

/** Retira elementos inteiros por busca simples: não degrada com HTML malformado. */
function removeElements(html, name) {
  const kept = [];
  let position = 0;
  for (;;) {
    const start = html.indexOf(`<${name}`, position);
    const end = start === -1 ? -1 : html.indexOf(`</${name}>`, start);
    if (end === -1) {
      return kept.concat(html.slice(position)).join(" ");
    }
    kept.push(html.slice(position, start));
    position = end + name.length + 3;
  }
}

/** Endereço completo de um link do Portal, ou null quando não é um endereço da web. */
function resolveLink(href) {
  const decoded = decodeEntities(href).trim();
  if (!URL.canParse(decoded, PORTAL_URL)) {
    return null;
  }
  const url = new URL(decoded, PORTAL_URL);
  return ["https:", "http:"].includes(url.protocol) ? url : null;
}

/**
 * Identificador do arquivo no endereço do Portal, ou null para qualquer outro link. A página às
 * vezes traz espaço no lugar de "+", e a leitura da consulta devolve os dois como espaço.
 */
export function parseContentId(href) {
  const url = resolveLink(href);
  if (url === null || !isAllowedUrl(url.href) || !/^\/portal\/exibirArquivo\.aspx$/i.test(url.pathname)) {
    return null;
  }
  const id = (url.searchParams.get("conteudo") ?? "").replace(/ /g, "+");
  return /^[A-Za-z0-9+/]+=*$/.test(id) ? id : null;
}

/** Links de um trecho, cada um com o título e o texto que vem depois dele. */
function parseLinks(html) {
  const links = [];
  for (const chunk of html.split(/<a\s/i).slice(1)) {
    const tagEnd = chunk.indexOf(">");
    const linkEnd = chunk.search(/<\/a>/i);
    const href = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(chunk.slice(0, Math.max(tagEnd, 0)));
    if (href !== null && linkEnd > tagEnd) {
      links.push({
        href: href[1] ?? href[2] ?? "",
        title: toPlainTitle(chunk.slice(tagEnd + 1, linkEnd)),
        description: toPlainTitle(chunk.slice(linkEnd), MAX_DESCRIPTION_LENGTH),
      });
    }
  }
  return links;
}

function parseSections(content, currentSection) {
  if (currentSection === null) {
    return [{ isCurrent: true, html: content }];
  }
  const sections = content
    .split(SECTION_MARKER)
    .slice(1)
    .map((html) => ({ isCurrent: toPlainTitle(html.split("<", 1)[0]) === currentSection, html }));
  if (!sections.some(({ isCurrent }) => isCurrent)) {
    throw new UnexpectedFormatError(`a seção "${currentSection}" não foi encontrada`);
  }
  return sections;
}

/** Arquivos listados em uma página e os links que saem dos endereços permitidos, nunca abertos. */
export function parseListPage(buffer, page) {
  const content = cutContent(buffer.toString("utf8"), CONTENT_START, CONTENT_END);
  const files = new Map();
  const externalLinks = new Map();
  for (const { isCurrent, html } of parseSections(content, page.currentSection)) {
    for (const { href, title, description } of parseLinks(html)) {
      const id = parseContentId(href);
      const url = resolveLink(href);
      if (id !== null) {
        const earlier = files.get(id);
        if (earlier === undefined || (isCurrent && !earlier.isCurrent)) {
          files.set(id, { id, title, description, isCurrent });
        }
      } else if (isCurrent && url !== null && !isAllowedUrl(url.href)) {
        externalLinks.set(url.href, { url: url.href, title });
      }
    }
  }
  if (![...files.values()].some(({ isCurrent }) => isCurrent)) {
    throw new UnexpectedFormatError("a página não traz nenhum arquivo em vigor");
  }
  return { files: [...files.values()], externalLinks: [...externalLinks.values()] };
}

/** Avisos do Portal, do mais novo para o mais antigo. O hash é só do texto visível. */
export function parseNotices(buffer) {
  const content = cutContent(buffer.toString("utf8"), CONTENT_START, CONTENT_END);
  const blocks = content.split('class="divInforme"').slice(1);
  if (blocks.length === 0) {
    throw new UnexpectedFormatError("a página não traz nenhum aviso");
  }
  return blocks.map((block) => {
    const match = /<a name="(\d{1,6})"><\/a>\s*<p>\s*(\d{2})\/(\d{2})\/(\d{4})\s*-([\s\S]*?)<\/p>([\s\S]*)$/.exec(
      block.split('id="paginacao"', 1)[0],
    );
    if (match === null) {
      throw new UnexpectedFormatError("aviso em formato desconhecido");
    }
    const [, id, day, month, year, title, body] = match;
    const text = decodeEntities(body.replace(/<[^<>]*>/g, " ")).replace(/\s+/g, " ");
    return {
      id: Number(id),
      published: `${year}-${month}-${day}`,
      title: toPlainTitle(title),
      // A assinatura cita sempre a Receita e o Comitê Gestor: não diz do que o aviso trata.
      text: toPlainTitle(text.split("Assinado por:", 1)[0], MAX_DESCRIPTION_LENGTH),
      sha256: sha256Buffer(Buffer.from(`${toPlainTitle(title)}\n${text.trim()}`, "utf8")),
    };
  });
}

const toLine = (html) =>
  decodeEntities(html.replace(/<[^<>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_LINE_LENGTH);

/**
 * Texto do cronograma da Receita, com uma linha por parágrafo e por linha de tabela, esta precedida
 * da data da seção. Guardar o texto, e não só o hash, permite dizer o que mudou.
 */
export function parseSchedule(buffer) {
  const content = cutContent(buffer.toString("utf8"), 'id="content-core"', 'id="viewlet-below-content');
  const visible = ["style", "script", "nav"].reduce(
    removeElements,
    content.slice(content.indexOf(">") + 1),
  );

  const lines = [];
  let section = "";
  // Cada pedaço começa em um título, em uma linha de tabela ou em um parágrafo.
  for (const chunk of visible.split(/(?=<(?:h[1-6]|tr|p|li|caption)\b)/i)) {
    const tag = /^<(\w+)/.exec(chunk)?.[1]?.toLowerCase() ?? "";
    if (tag === "tr") {
      const cells = chunk
        .split(/<\/tr\s*>/i, 1)[0]
        .split(/(?=<t[hd]\b)/i)
        .map(toLine)
        .filter(Boolean);
      const isHeader = !/<td\b/i.test(chunk);
      if (cells.length > 0 && !isHeader) {
        lines.push(`${section}: ${cells.join(" | ")}`);
      }
      continue;
    }
    const line = toLine(chunk);
    if (line === "" || tag === "caption") {
      continue;
    }
    if (/^h[1-6]$/.test(tag)) {
      section = line;
    }
    lines.push(line);
  }
  if (!lines.some((line) => line.includes(" | "))) {
    throw new UnexpectedFormatError("a tabela do cronograma não foi encontrada");
  }
  return lines;
}

/** Nome do arquivo no cabeçalho da resposta, ou null. O Portal manda os acentos em UTF-8 sem avisar. */
export function readFileName(headers) {
  const match = /filename\s*=\s*(?:"([^"]*)"|([^;]*))/i.exec(headers.get("content-disposition") ?? "");
  const raw = (match?.[1] ?? match?.[2] ?? "").trim();
  if (raw === "") {
    return null;
  }
  const decoded = Buffer.from(raw, "latin1").toString("utf8");
  return decoded.includes("\uFFFD") ? raw : decoded;
}
