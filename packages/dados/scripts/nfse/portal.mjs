import { sha256Buffer } from "../parsers.mjs";
import { UnexpectedFormatError } from "../robot/fetcher.mjs";
import { decodeEntities, toPlainTitle } from "../robot/text.mjs";
import { toIsoDate } from "./registry.mjs";
import { isAllowedUrl, normalizeLink, readFileName } from "./sources.mjs";

const FILE_PATH = /\.(?:pdf|xlsx?|xsd|zip|docx?|csv|json|xml)$/i;
const MIN_YEAR = "2000";
const MAX_DEPTH = 80;

function parsePage(buffer) {
  let page;
  try {
    page = JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new UnexpectedFormatError("a resposta não é JSON");
  }
  if (page === null || typeof page !== "object" || page.blocks === null || typeof page.blocks !== "object") {
    throw new UnexpectedFormatError("a página não tem o conteúdo esperado");
  }
  return page;
}

function parseItems(page) {
  const { items } = page;
  if (!Array.isArray(items) || items.some((item) => typeof item?.["@id"] !== "string")) {
    throw new UnexpectedFormatError("a página não traz a lista de itens");
  }
  if (page.items_total !== items.length) {
    throw new UnexpectedFormatError("a lista de itens veio incompleta");
  }
  return items;
}

/** Visita os objetos do conteúdo. Passar da profundidade é falha, para nada ser ignorado calado. */
function visit(node, onObject, depth = 0) {
  if (node === null || typeof node !== "object") {
    return;
  }
  if (depth > MAX_DEPTH) {
    throw new UnexpectedFormatError("a página tem conteúdo aninhado demais");
  }
  onObject(node);
  for (const child of Object.values(node)) {
    visit(child, onObject, depth + 1);
  }
}

function collectLinks(blocks) {
  const links = [];
  visit(blocks, (node) => {
    for (const key of ["url", "@id", "href"]) {
      if (typeof node[key] === "string") {
        links.push(node[key]);
      }
    }
    if (typeof node.html === "string") {
      for (const [, quoted, single] of node.html.matchAll(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
        links.push(decodeEntities(quoted ?? single ?? ""));
      }
    }
  });
  return links;
}

/** O portal usa datas anteriores a 2000 quando o campo está vazio. */
function toKnownDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && value >= MIN_YEAR
    ? value
    : null;
}

/** Arquivos de uma pasta: os guardados nela e os citados no texto, que podem estar em outra. */
export function parseFolder(buffer, page) {
  const content = parsePage(buffer);
  const files = new Map();
  const externalLinks = new Set();

  for (const item of parseItems(content)) {
    const url = item["@type"] === "File" ? normalizeLink(item["@id"], page.path) : null;
    if (url !== null && isAllowedUrl(url)) {
      const title = toPlainTitle(String(item.title ?? ""));
      files.set(url, { url, title, modified: toKnownDate(item.modified), page: page.title });
    }
  }
  for (const href of collectLinks(content.blocks)) {
    const url = normalizeLink(href.trim(), page.path);
    if (url === null) {
      continue;
    }
    if (!isAllowedUrl(`${url}/`)) {
      externalLinks.add(url);
    } else if (!files.has(url) && (FILE_PATH.test(url) || /\/@@(?:download|display-file)\b/.test(href))) {
      const title = toPlainTitle(readFileName(url));
      files.set(url, { url, title, modified: null, page: page.title });
    }
  }
  if (files.size === 0) {
    throw new UnexpectedFormatError("a página não traz nenhum arquivo");
  }
  return { files: [...files.values()], externalLinks: [...externalLinks] };
}

export function parseNotices(buffer, page) {
  const notices = parseItems(parsePage(buffer))
    .filter((item) => item["@type"] !== "Image")
    .map((item) => ({
      url: normalizeLink(item["@id"], page.path),
      title: toPlainTitle(String(item.title ?? "")),
      description: toPlainTitle(String(item.description ?? "")),
      published: toKnownDate(item.effective),
    }))
    .filter(({ url }) => url !== null && isAllowedUrl(url));
  if (notices.length === 0) {
    throw new UnexpectedFormatError("a página não traz nenhuma notícia");
  }
  return notices;
}

const RELEVANT_NOTICE = [
  /\b(?:ibs|cbs|rtc|xsd|cst|mei|danfse|cclasstrib|cindop|leiautes?|layouts?|releases?|esquemas?)\b/,
  /\bnotas? tecnicas?\b|\bnt ?\d/,
  /\bsimples nacional\b|\breforma tributaria\b|\bcronograma\b|\bobrigatoriedade\b/,
  /\batos? (?:tecnicos? )?conjuntos?\b/,
];

export function isRelevantNotice({ title, description }) {
  const text = `${title} ${description}`
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  return RELEVANT_NOTICE.some((pattern) => pattern.test(text));
}

/** SHA-256 só do texto do comunicado: troca de imagem ou de data de edição não conta. */
export function hashNoticeText(buffer) {
  const page = parsePage(buffer);
  const parts = [];
  for (const id of page.blocks_layout?.items ?? []) {
    const block = page.blocks[id];
    if (typeof block?.html === "string") {
      parts.push(decodeEntities(block.html.replace(/<[^<>]*>/g, " ")));
    }
    visit(block?.value, (node) => {
      if (typeof node.text === "string") {
        parts.push(node.text);
      }
    });
  }
  const text = parts.join(" ").replace(/\s+/g, " ").trim();
  if (text === "") {
    throw new UnexpectedFormatError("o comunicado veio sem texto");
  }
  const heading = `${page.title ?? ""}\n${page.description ?? ""}`.replace(/[^\S\n]+/g, " ").trim();
  return sha256Buffer(Buffer.from(`${heading}\n${text}`, "utf8"));
}

/** Conteúdo de cada elemento, por divisão simples: não degrada com HTML malformado. */
function splitElements(html, openTag, closeTag) {
  return html
    .split(openTag)
    .slice(1)
    .map((chunk) => chunk.slice(chunk.indexOf(">") + 1).split(closeTag)[0]);
}

function parseStage(cellHtml, release) {
  const text = toPlainTitle(cellHtml);
  const match = /^(\d{2}\/\d{2}\/\d{4})(?: (Implantad[oa]))?$/i.exec(text);
  const date = match === null ? null : toIsoDate(match[1]);
  if (date === null) {
    throw new UnexpectedFormatError(`Release ${release} em formato desconhecido: "${text}"`);
  }
  return { date, deployed: match[2] !== undefined };
}

/**
 * Cronograma das releases da NT 009. Toda release registrada precisa aparecer com data legível:
 * qualquer outra coisa é falha de leitura, nunca ausência de mudança.
 */
export function parseSchedule(buffer, registeredReleases) {
  const tables = [];
  visit(parsePage(buffer).blocks, (node) => {
    if (typeof node.html === "string") {
      tables.push(...splitElements(node.html, /<table\b/i, /<\/table>/i));
    }
  });
  const toCells = (row) => splitElements(row, /<t[hd]\b/i, /<\/t[hd]>/i);
  const schedules = tables
    .map((table) => splitElements(table, /<tr\b/i, /<\/tr>/i).map(toCells))
    .filter((rows) => {
      const header = (rows[0] ?? []).map((cell) => toPlainTitle(cell).toLowerCase());
      return (
        header.length === 3 &&
        header[0] === "release" &&
        header[1].endsWith("produção restrita") &&
        header[2].endsWith("produção")
      );
    });
  if (schedules.length !== 1) {
    throw new UnexpectedFormatError("a tabela do cronograma não foi encontrada");
  }

  const releases = new Map();
  for (const cells of schedules[0].slice(1)) {
    const name = toPlainTitle(cells[0] ?? "");
    const release = Number(/^Release (\d{1,3})$/i.exec(name)?.[1]);
    if (cells.length !== 3 || !Number.isInteger(release) || releases.has(release)) {
      throw new UnexpectedFormatError(`linha do cronograma em formato desconhecido: "${name}"`);
    }
    releases.set(release, {
      release,
      restricted: parseStage(cells[1], release),
      production: parseStage(cells[2], release),
    });
  }
  const missing = registeredReleases.find(({ release }) => !releases.has(release));
  if (missing !== undefined) {
    throw new UnexpectedFormatError(`a Release ${missing.release} não aparece no cronograma`);
  }
  return [...releases.values()];
}
