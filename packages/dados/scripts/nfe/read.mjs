import { BlockedDownloadError, requestWithCurl } from "../download.mjs";
import { sha256Buffer } from "../parsers.mjs";
import { UnexpectedFormatError, readSources } from "../robot/fetcher.mjs";
import { DEFAULT_XLSX_LIMITS } from "../xlsx-reader.mjs";
import { parseListPage, parseNotices, parseSchedule, readFileName } from "./portal.mjs";
import {
  LIST_PAGES,
  NOTICES_PAGE,
  PORTAL_HEADERS,
  PORTAL_URL,
  SCHEDULE_PAGE,
  TABLES_PAGE_ID,
  isAllowedUrl,
  toFileUrl,
} from "./sources.mjs";
import { isReformRelated } from "./titles.mjs";

const MB = 1024 * 1024;
export const MAX_PAGE_BYTES = 2 * MB;
export const MAX_DOCUMENT_BYTES = 20 * MB;
/** O leitor de planilhas recusa arquivo maior do que este. */
export const MAX_TABLE_BYTES = DEFAULT_XLSX_LIMITS.maxArchiveBytes;

function toPageSource({ id, title, url }, parse) {
  const isPortal = url.startsWith(PORTAL_URL);
  return {
    id,
    title,
    page: url,
    url,
    maxBytes: MAX_PAGE_BYTES,
    accept: "text/html",
    headers: isPortal ? PORTAL_HEADERS : {},
    hasFallback: isPortal,
    parse,
  };
}

export function buildPageSources() {
  return [
    ...LIST_PAGES.map((page) => toPageSource(page, (content) => parseListPage(content, page))),
    toPageSource(NOTICES_PAGE, parseNotices),
    toPageSource(SCHEDULE_PAGE, parseSchedule),
  ];
}

/**
 * Nome, tamanho e SHA-256. O Portal responde a um endereço inválido com uma página comum: isso é
 * falha de leitura, e não versão nova. `inspect` recebe o conteúdo da planilha, quando interessa.
 */
export function toFileSource({ id, title, pageId }, inspect = () => null) {
  const url = toFileUrl(id);
  return {
    id,
    title,
    page: url,
    url,
    maxBytes: pageId === TABLES_PAGE_ID ? MAX_TABLE_BYTES : MAX_DOCUMENT_BYTES,
    accept: "*/*",
    headers: PORTAL_HEADERS,
    hasFallback: true,
    parse(content, headers) {
      if (content.length === 0) {
        throw new UnexpectedFormatError("o arquivo veio vazio");
      }
      if (/^\s*(?:\uFEFF|ï»¿)?\s*<(?:!doctype|html|\?xml)/i.test(content.subarray(0, 512).toString("latin1"))) {
        throw new UnexpectedFormatError("a resposta não é o arquivo esperado");
      }
      const sha256 = sha256Buffer(content);
      return {
        size: content.length,
        sha256,
        fileName: readFileName(headers),
        table: inspect(content, sha256),
      };
    },
  };
}

function assertAllowedUrl(url) {
  if (!isAllowedUrl(url)) {
    throw new BlockedDownloadError("endereço fora dos domínios oficiais permitidos");
  }
}

/** Se o `fetch` não conectar ao Portal, tenta o curl com os certificados raiz versionados. */
function readPortalWithCurl(url, { maxBytes, timeoutMs }) {
  const maxTimeSec = Math.max(1, Math.floor(timeoutMs / 1000));
  return requestWithCurl(url, {
    maxBytes,
    maxTimeSec,
    connectTimeoutSec: maxTimeSec,
    assertUrl: assertAllowedUrl,
  });
}

export function readAll(sources, options = {}) {
  return readSources(sources, { fallbackFn: readPortalWithCurl, ...options, isAllowedUrl });
}

export function isRelated(file, page) {
  return page.allRelated || isReformRelated(file.title, file.description);
}

/**
 * O que existe hoje nas páginas oficiais, para o mantenedor revisar no diff e registrar. Só os
 * arquivos em vigor ligados à reforma têm o conteúdo conferido. Exige todas as fontes lidas.
 */
export async function takeSnapshot(options) {
  const assertAllRead = (sources, results) => {
    const failed = sources.filter(({ id }) => !results.get(id).ok);
    if (failed.length > 0) {
      const reasons = failed.map(({ id, title }) => `${title}: ${results.get(id).message}`);
      throw new Error(`Lista não gravada. Fontes não lidas: ${reasons.join("; ")}`);
    }
  };
  const pageSources = buildPageSources();
  const pages = await readAll(pageSources, options);
  assertAllRead(pageSources, pages);

  const listed = LIST_PAGES.map((page) => ({ page, ...pages.get(page.id).value }));
  const watched = new Map(
    listed.flatMap(({ page, files }) =>
      files
        .filter((file) => file.isCurrent && isRelated(file, page))
        .map((file) => [file.id, toFileSource({ ...file, pageId: page.id })]),
    ),
  );
  const contents = await readAll([...watched.values()], options);
  assertAllRead([...watched.values()], contents);

  const describe = ({ id, title }) => {
    const content = contents.get(id)?.value;
    return content === undefined ? { id, title } : { id, title, size: content.size, sha256: content.sha256 };
  };
  return {
    pages: Object.fromEntries(listed.map(({ page, files }) => [page.id, files.map(describe)])),
    externalLinks: [
      ...new Set(listed.flatMap(({ externalLinks }) => externalLinks.map(({ url }) => url))),
    ].sort(),
    notices: pages.get(NOTICES_PAGE.id).value.map(({ id, title, sha256 }) => ({ id, title, sha256 })),
    schedule: pages.get(SCHEDULE_PAGE.id).value,
  };
}
