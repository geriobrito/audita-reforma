import { sha256Buffer } from "../parsers.mjs";
import { FETCH_LIMITS, UnexpectedFormatError, readSources } from "../robot/fetcher.mjs";
import { limitChanges } from "../robot/items.mjs";
import { NOTICE_PAGE_ID, compareAnnexNotice, readAnnexNotice } from "./annex-notice.mjs";
import { toBrasiliaDate } from "../robot/text.mjs";
import {
  compareDocuments,
  compareNoticeTexts,
  compareReleases,
  describeNewFile,
  describeNewNotice,
} from "./changes.mjs";
import { LAW_PAGE, compareExcerpts, isLawUrl, parseLawPage } from "./law.mjs";
import { NORMS_PAGE, compareNorms, findMissingNorm, isNormsUrl, parseNorms } from "./norms.mjs";
import { hashNoticeText, isRelevantNotice, parseFolder, parseNotices, parseSchedule } from "./portal.mjs";
import {
  FOLDER_PAGES,
  NOTICES_PAGE,
  SCHEDULE_PAGE,
  isAllowedUrl,
  toApiUrl,
  toDownloadUrl,
  toPageUrl,
} from "./sources.mjs";

const MB = 1024 * 1024;
export const MAX_PAGE_BYTES = 2 * MB;
export const MAX_DOCUMENT_BYTES = 20 * MB;
/** Teto de arquivos novos baixados por execução. */
export const MAX_INSPECTED_FILES = 10;
export const MAX_REPORTED_CHANGES = 40;
const NEW_FILES_BUDGET_MS = 120_000;
/** A página da lei tem mais de 5 MB e é lida uma vez só, para todos os trechos. */
export const MAX_LAW_BYTES = 12 * MB;
const LAW_LIMITS = { attemptTimeoutMs: 45_000, fileBudgetMs: 100_000 };

/**
 * Tamanho e SHA-256, sem abrir o arquivo. O começo precisa ser o do tipo esperado: página de erro
 * entregue no lugar do documento é falha de acesso, e não versão nova.
 */
function describeFile(buffer, url) {
  const isPdf = /\.pdf$/i.test(url);
  const isZip = /\.(?:zip|xlsx|docx)$/i.test(url);
  const head = buffer.subarray(0, 1024).toString("latin1");
  if ((isPdf && !head.includes("%PDF-")) || (isZip && !head.startsWith("PK"))) {
    throw new UnexpectedFormatError("a resposta não é o arquivo esperado");
  }
  if (buffer.length === 0) {
    throw new UnexpectedFormatError("o arquivo veio vazio");
  }
  return { size: buffer.length, sha256: sha256Buffer(buffer) };
}

function toFileSource(url, title) {
  return {
    id: url,
    title,
    page: url,
    url: toDownloadUrl(url),
    maxBytes: MAX_DOCUMENT_BYTES,
    accept: "*/*",
    parse: (buffer) => describeFile(buffer, url),
  };
}

function toPageSource({ id, title, path }, parse) {
  return {
    id,
    title,
    page: toPageUrl(path),
    url: toApiUrl(path),
    maxBytes: MAX_PAGE_BYTES,
    accept: "application/json",
    parse,
  };
}

/** A LC 214 e as normas que a alteraram: cada fonte só pode abrir o próprio endereço. */
function buildLawSources(excerpts) {
  return [
    {
      ...LAW_PAGE,
      page: LAW_PAGE.url,
      maxBytes: MAX_LAW_BYTES,
      accept: "text/html",
      limits: LAW_LIMITS,
      isAllowedUrl: isLawUrl,
      parse: (buffer) => parseLawPage(buffer, excerpts),
    },
    {
      ...NORMS_PAGE,
      page: NORMS_PAGE.url,
      maxBytes: MAX_PAGE_BYTES,
      accept: "application/json",
      isAllowedUrl: isNormsUrl,
      parse: parseNorms,
    },
  ];
}

/** Na página da RTC, a mesma leitura traz também o aviso sobre o Anexo VIII. */
function parseFolderPage(buffer, page) {
  const folder = parseFolder(buffer, page);
  return page.id === NOTICE_PAGE_ID ? { ...folder, annexNotice: readAnnexNotice(buffer) } : folder;
}

function buildPageSources(registry, excerpts) {
  return [
    ...FOLDER_PAGES.map((page) => toPageSource(page, (buffer) => parseFolderPage(buffer, page))),
    toPageSource(SCHEDULE_PAGE, (buffer) => parseSchedule(buffer, registry.releases)),
    toPageSource(NOTICES_PAGE, (buffer) => parseNotices(buffer, NOTICES_PAGE)),
    ...registry.notices.map((url) =>
      toPageSource({ id: url, title: "Comunicado registrado", path: new URL(url).pathname }, hashNoticeText),
    ),
    ...buildLawSources(excerpts),
  ];
}

function buildSources(registry, excerpts) {
  return [
    ...buildPageSources(registry, excerpts),
    ...registry.documents.map(({ url, title }) => toFileSource(url, title)),
  ];
}

function toFailure(source, { kind, message, detail }) {
  const host = new URL(source.url).host;
  return { kind, host, source: source.title, url: source.page, message, detail };
}

/** Lê o conteúdo já obtido de cada página; a que falhou fica de fora. */
function collectPages(results) {
  const folders = FOLDER_PAGES.map(({ id }) => results.get(id)).filter((result) => result.ok);
  const files = new Map();
  for (const file of folders.flatMap(({ value }) => value.files)) {
    const previous = files.get(file.url);
    if (previous === undefined || (previous.modified === null && file.modified !== null)) {
      files.set(file.url, file);
    }
  }
  const notices = results.get(NOTICES_PAGE.id);
  return {
    files,
    notices: notices.ok ? notices.value : [],
    externalLinks: [...new Set(folders.flatMap(({ value }) => value.externalLinks))].sort(),
  };
}

function pickValues(results, ids) {
  return new Map(
    ids.flatMap((id) => {
      const result = results.get(id);
      return result.ok ? [[id, result.value]] : [];
    }),
  );
}

/** Trecho que não pôde ser lido e lista de normas incompleta são falhas, mesmo com a página no ar. */
function findLawFailures(results, excerpts, knownNorms) {
  const toFormatFailure = ({ title, url }, message) => toFailure({ title, url, page: url }, { kind: "format", message });
  const law = results.get(LAW_PAGE.id);
  const norms = results.get(NORMS_PAGE.id);
  const missing = norms.ok ? findMissingNorm(knownNorms, norms.value) : undefined;
  return [
    ...excerpts.flatMap((excerpt) => {
      const reading = law.ok ? law.value.get(excerpt.id) : { ok: true };
      return reading.ok ? [] : [toFormatFailure(excerpt, reading.message)];
    }),
    ...(missing === undefined
      ? []
      : [toFormatFailure(NORMS_PAGE, `a lista veio sem uma norma já registrada: ${missing.name}`)]),
  ];
}

/** Baixa os arquivos novos, em uma rodada só, para informar tamanho e SHA-256. */
async function inspectNewFiles(files, options) {
  const sources = files.slice(0, MAX_INSPECTED_FILES).map((file) => toFileSource(file.url, file.title));
  const results = await readSources(sources, {
    ...options,
    rounds: 1,
    limits: { ...options.limits, hostBudgetMs: Math.min(NEW_FILES_BUDGET_MS, options.limits.hostBudgetMs) },
  });
  const skipped = { ok: false, kind: "skipped", message: "passou do limite de arquivos por execução" };
  return {
    changes: files.map((file) => describeNewFile(file, results.get(file.url) ?? skipped)),
    // Arquivo grande demais já aparece no aviso de mudança; só acesso e formato contam como falha.
    failures: sources.flatMap((source) => {
      const result = results.get(source.id);
      return result.ok || result.kind === "blocked" ? [] : [toFailure(source, result)];
    }),
  };
}

/**
 * Confere todas as fontes. O resultado separa o que mudou (`changes`) do que não pôde ser lido
 * (`failures`); `complete` só é verdadeiro quando nenhuma leitura falhou.
 */
export async function runCheck({ registry, known, excerpts, knownLaw, limits = FETCH_LIMITS, ...rest }) {
  const options = { limits, ...rest, isAllowedUrl };
  const nowFn = options.nowFn ?? Date.now;
  const sources = buildSources(registry, excerpts);
  const results = await readSources(sources, options);
  const pages = collectPages(results);

  const knownFiles = new Set([...known.files, ...registry.documents.map(({ url }) => url)]);
  const newFiles = [...pages.files.values()].filter(({ url }) => !knownFiles.has(url));
  const inspected = await inspectNewFiles(newFiles, options);

  const knownNotices = new Set(known.notices);
  const newNotices = pages.notices.filter(({ url }) => !knownNotices.has(url));
  const schedule = results.get(SCHEDULE_PAGE.id);
  const releases = schedule.ok ? schedule.value : [];
  const law = results.get(LAW_PAGE.id);
  const norms = results.get(NORMS_PAGE.id);
  const lawNorms = compareNorms(knownLaw.norms, norms.ok ? norms.value : []);
  const noticePage = results.get(NOTICE_PAGE_ID);
  const modifiedByUrl = new Map([...pages.files.values()].map(({ url, modified }) => [url, modified]));

  const changes = [
    ...(law.ok ? compareExcerpts(excerpts, law.value, knownLaw.excerpts) : []),
    ...lawNorms.changes,
    ...(noticePage.ok ? compareAnnexNotice(known.annexNotice, noticePage.value.annexNotice) : []),
    ...compareReleases(registry.releases, releases, toBrasiliaDate(nowFn())),
    ...compareDocuments(
      registry.documents,
      pickValues(results, registry.documents.map(({ url }) => url)),
      modifiedByUrl,
    ),
    ...inspected.changes,
    ...newNotices.filter(isRelevantNotice).map(describeNewNotice),
    ...compareNoticeTexts(known.noticeTexts, pickValues(results, registry.notices)),
  ];
  const failures = [
    ...sources.flatMap((source) => {
      const result = results.get(source.id);
      return result.ok ? [] : [toFailure(source, result)];
    }),
    ...findLawFailures(results, excerpts, knownLaw.norms),
    ...inspected.failures,
  ];

  return {
    report: {
      complete: failures.length === 0,
      sourceCount: sources.length + Math.min(newFiles.length, MAX_INSPECTED_FILES),
      changes: limitChanges(changes, MAX_REPORTED_CHANGES),
      failures,
      releases,
    },
    allChanges: changes,
    externalLinks: pages.externalLinks,
    otherNotices: newNotices.filter((notice) => !isRelevantNotice(notice)),
    otherNorms: lawNorms.others,
  };
}

/** O que existe hoje no portal, para o mantenedor revisar e registrar. Exige todas as páginas lidas. */
export async function takeSnapshot({ registry, excerpts, ...options }) {
  const sources = buildPageSources(registry, excerpts);
  const results = await readSources(sources, { ...options, isAllowedUrl });
  const failed = [
    ...sources.filter(({ id }) => !results.get(id).ok).map(({ id, title }) => [title, results.get(id).message]),
    ...findLawFailures(results, excerpts, []).map(({ source, message }) => [source, message]),
  ];
  if (failed.length > 0) {
    const reasons = failed.map(([title, message]) => `${title}: ${message}`);
    throw new Error(`Lista não gravada. Fontes não lidas: ${reasons.join("; ")}`);
  }
  const pages = collectPages(results);
  return {
    known: {
      files: [...pages.files.keys()].sort(),
      notices: pages.notices.map(({ url }) => url).sort(),
      noticeTexts: Object.fromEntries(pickValues(results, registry.notices)),
      annexNotice: results.get(NOTICE_PAGE_ID).value.annexNotice,
    },
    law: {
      norms: results.get(NORMS_PAGE.id).value.sort((a, b) => Number(a.code) - Number(b.code)),
      excerpts: Object.fromEntries([...results.get(LAW_PAGE.id).value].map(([id, { rows }]) => [id, rows])),
    },
  };
}
