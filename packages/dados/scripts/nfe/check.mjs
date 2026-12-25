import { FETCH_LIMITS } from "../robot/fetcher.mjs";
import { limitChanges } from "../robot/items.mjs";
import {
  compareSchedule,
  describeChangedFile,
  describeExternalLink,
  describeNewFile,
  describeNotice,
  describeRenamedFile,
  describeWithdrawnFile,
} from "./changes.mjs";
import { buildPageSources, isRelated, readAll, toFileSource } from "./read.mjs";
import { LIST_PAGES, NOTICES_PAGE, SCHEDULE_PAGE, TABLES_PAGE_ID } from "./sources.mjs";
import { inspectWorkbook } from "./tables.mjs";
import { compareVersions, isReformRelated, isRelatedNotice, parseDocument } from "./titles.mjs";
import { sha256Buffer } from "../parsers.mjs";

/** Teto de arquivos novos baixados por execução. */
export const MAX_INSPECTED_FILES = 15;
export const MAX_REPORTED_CHANGES = 25;
const NEW_FILES_BUDGET_MS = 180_000;
const SKIPPED = { ok: false, kind: "skipped", message: "passou do limite de arquivos por execução" };

const isWatched = (file) => file.sha256 !== undefined;

function toFailure(source, { kind, message, detail }) {
  const host = new URL(source.url).host;
  return { kind, host, source: source.title, url: source.page, message, detail };
}

/**
 * Arquivos cujo conteúdo é conferido em toda execução: as planilhas do catálogo, com o hash do
 * manifesto, e os demais já revisados que tratam da reforma, com o hash de known.json.
 */
function buildWatchedFiles(known, catalog) {
  const workbooks = new Map(catalog.workbooks.map((workbook) => [workbook.id, workbook]));
  const tablesPage = LIST_PAGES.find(({ id }) => id === TABLES_PAGE_ID);
  const titles = new Map(known.pages[TABLES_PAGE_ID].map(({ id, title }) => [id, title]));
  const watched = new Map(
    catalog.workbooks.map((workbook) => [
      workbook.id,
      {
        id: workbook.id,
        title: titles.get(workbook.id) ?? workbook.filename,
        size: workbook.size,
        sha256: workbook.sha256,
        page: tablesPage,
        workbook,
      },
    ]),
  );
  for (const page of LIST_PAGES) {
    for (const file of known.pages[page.id]) {
      if (isWatched(file) && !workbooks.has(file.id) && !watched.has(file.id)) {
        watched.set(file.id, { ...file, page });
      }
    }
  }
  return [...watched.values()];
}

/** Só abre a planilha quando ela mudou: o hash igual já responde à pergunta. */
function toWatchedSource(file, tables) {
  return toFileSource({ ...file, pageId: file.page.id }, (content, sha256) =>
    file.page.id === TABLES_PAGE_ID && sha256 !== file.sha256 ? inspectWorkbook(content, tables) : null,
  );
}

/** Diz se o importador consegue ler a planilha como está no catálogo; senão, o motivo. */
function findImportProblem({ workbook }, content) {
  const missing = Object.entries(workbook.tables).find(
    ([table, { sheetName }]) =>
      !content.table.tables.some((found) => found.table === table && found.sheetName === sheetName),
  );
  return missing === undefined
    ? null
    : `a tabela \`${missing[0]}\` não foi encontrada na aba registrada em \`sources.mjs\``;
}

function compareWatchedFiles(watched, results) {
  const changes = [];
  const proposals = [];
  for (const file of watched) {
    const result = results.get(file.id);
    if (!result.ok || result.value.sha256 === file.sha256) {
      continue;
    }
    let proposal;
    if (file.workbook !== undefined) {
      const problem = findImportProblem(file, result.value);
      proposals.push({ id: file.id, sha256: result.value.sha256, isImportable: problem === null });
      proposal =
        problem === null
          ? "o robô importa a tabela, roda os testes e propõe um pull request para revisão."
          : `o robô não consegue gerar, porque ${problem}. Ajuste o catálogo à mão.`;
    }
    changes.push({ page: file.page, change: describeChangedFile(file, file.page, result.value, { proposal }) });
  }
  return { changes, proposals };
}

/** Versão nova do mesmo documento em vigor: a saída da anterior é consequência, e não novidade. */
function isSuperseded(known, currentFiles) {
  const { number, version } = parseDocument(known.title);
  return currentFiles.some((file) => {
    const current = parseDocument(file.title);
    return (
      number !== null &&
      version !== null &&
      current.number === number &&
      current.version !== null &&
      compareVersions(current.version, version) > 0
    );
  });
}

function compareListedFiles(page, listedFiles, watched, catalog) {
  const listed = new Map(listedFiles.map((file) => [file.id, file]));
  const currentFiles = listedFiles.filter(({ isCurrent }) => isCurrent);
  return watched
    .filter((file) => file.page.id === page.id)
    .flatMap((file) => {
      const current = listed.get(file.id);
      if (current?.isCurrent) {
        const isRenamed = current.title !== file.title && file.title !== file.workbook?.filename;
        return isRenamed ? [describeRenamedFile(file, current, page)] : [];
      }
      const workbook = catalog.workbooks.find(({ id }) => id === file.id);
      if (workbook === undefined && isSuperseded(file, currentFiles)) {
        return [];
      }
      const usedByPackage = workbook === undefined ? null : `${workbook.documentVersion}, ${workbook.filename}`;
      return [describeWithdrawnFile(file, current, page, { usedByPackage })];
    });
}

/** Baixa os arquivos novos, em uma rodada só, para informar nome, tamanho, SHA-256 e diferença. */
async function inspectNewFiles(files, catalog, options) {
  const sources = files
    .slice(0, MAX_INSPECTED_FILES)
    .map(({ file, page }) =>
      toFileSource({ ...file, pageId: page.id }, (content) =>
        page.id === TABLES_PAGE_ID ? inspectWorkbook(content, catalog.tables) : null,
      ),
    );
  const { limits } = options;
  const results = await readAll(sources, {
    ...options,
    rounds: 1,
    limits: { ...limits, hostBudgetMs: Math.min(NEW_FILES_BUDGET_MS, limits.hostBudgetMs) },
  });
  return { sources, results };
}

function isRelatedContent(reading) {
  return (
    reading.ok &&
    (isReformRelated((reading.value.fileName ?? "").replaceAll("_", " ")) ||
      (reading.value.table?.tables.length ?? 0) > 0)
  );
}

function compareNotices(known, notices) {
  const knownById = new Map(known.notices.map((notice) => [notice.id, notice]));
  const oldestKnown = Math.min(...knownById.keys());
  const changes = notices.flatMap((notice) => {
    const registered = knownById.get(notice.id);
    const isNew = registered === undefined && notice.id > oldestKnown;
    const isChanged = registered !== undefined && registered.sha256 !== notice.sha256;
    return isNew || isChanged ? [{ notice, change: describeNotice(notice, { isChanged }) }] : [];
  });
  return {
    related: changes.filter(({ notice }) => isRelatedNotice(notice)).map(({ change }) => change),
    others: changes.filter(({ notice }) => !isRelatedNotice(notice)).map(({ change }) => change.title),
  };
}

/**
 * Confere todas as fontes da NF-e. O resultado separa mudança em tabela, mudança em documento,
 * aviso ou cronograma e o que não pôde ser lido; `complete` só é verdadeiro sem nenhuma falha.
 */
export async function runCheck({ known, catalog, limits = FETCH_LIMITS, ...rest }) {
  const options = { limits, ...rest };
  const watched = buildWatchedFiles(known, catalog);
  const pageSources = buildPageSources();
  const sources = [...pageSources, ...watched.map((file) => toWatchedSource(file, catalog.tables))];
  const results = await readAll(sources, options);

  const pages = LIST_PAGES.flatMap((page) => {
    const result = results.get(page.id);
    return result.ok ? [{ page, ...result.value }] : [];
  });
  const watchedIds = new Set(watched.map(({ id }) => id));
  const newFiles = pages.flatMap(({ page, files }) => {
    const knownIds = new Set(known.pages[page.id].map(({ id }) => id));
    return files
      .filter(({ id }) => !knownIds.has(id) && !watchedIds.has(id))
      .map((file) => ({ file, page }));
  });
  const isTableFile = ({ page }) => page.id === TABLES_PAGE_ID;
  // Na página de tabelas, todo arquivo novo é aberto: o título pode não dizer do que ele trata.
  const toInspect = newFiles.filter((item) => isTableFile(item) || isRelated(item.file, item.page));
  const inspected = await inspectNewFiles(toInspect, catalog, options);
  const readingOf = ({ file }) => inspected.results.get(file.id) ?? SKIPPED;
  const relatedFiles = toInspect.filter(
    (item) => isRelated(item.file, item.page) || isRelatedContent(readingOf(item)),
  );

  const byContent = compareWatchedFiles(watched, results);
  const pageChanges = [
    ...relatedFiles.map((item) => ({
      page: item.page,
      change: describeNewFile(item.file, item.page, readingOf(item), {
        knownFiles: known.pages[item.page.id],
        listedFiles: pages.find(({ page }) => page.id === item.page.id).files,
      }),
    })),
    ...byContent.changes,
    ...pages.flatMap(({ page, files }) =>
      compareListedFiles(page, files, watched, catalog).map((change) => ({ page, change })),
    ),
  ];
  const knownLinks = new Set(known.externalLinks);
  const externalLinks = pages.flatMap(({ page, externalLinks: links }) =>
    links.map((link) => ({ page, link, isRelated: isReformRelated(link.title) })),
  );
  const newLinks = externalLinks.filter(({ link }) => !knownLinks.has(link.url));
  pageChanges.push(
    ...newLinks
      .filter((item) => item.isRelated)
      .map(({ page, link }) => ({ page, change: describeExternalLink(link, page) })),
  );

  const notices = results.get(NOTICES_PAGE.id);
  const noticeChanges = notices.ok ? compareNotices(known, notices.value) : { related: [], others: [] };
  const schedule = results.get(SCHEDULE_PAGE.id);
  const scheduleChanges = schedule.ok
    ? compareSchedule(
        known.schedule,
        schedule.value,
        sha256Buffer(Buffer.from(schedule.value.join("\n"), "utf8")),
      )
    : [];

  const failures = [
    ...sources.flatMap((source) => {
      const result = results.get(source.id);
      return result.ok ? [] : [toFailure(source, result)];
    }),
    // Arquivo novo grande demais já aparece no aviso; só acesso e formato contam como falha.
    ...inspected.sources.flatMap((source) => {
      const result = inspected.results.get(source.id);
      return result.ok || result.kind === "blocked" ? [] : [toFailure(source, result)];
    }),
  ];
  const tableChanges = pageChanges.filter(isTableFile).map(({ change }) => change);
  const documentChanges = [
    ...scheduleChanges,
    ...pageChanges.filter((item) => !isTableFile(item)).map(({ change }) => change),
    ...noticeChanges.related,
  ];
  const { proposals } = byContent;
  const isCatalogRead = catalog.workbooks.every(({ id }) => results.get(id).ok);

  return {
    report: {
      complete: failures.length === 0,
      sourceCount: sources.length + inspected.sources.length,
      tableChanges: limitChanges(tableChanges, MAX_REPORTED_CHANGES),
      documentChanges: limitChanges(documentChanges, MAX_REPORTED_CHANGES),
      failures,
      // Só links da reforma: vão também para o texto do pull request.
      externalLinks: externalLinks.filter((item) => item.isRelated).map(({ link }) => link),
      canPropose:
        isCatalogRead && proposals.length > 0 && proposals.every(({ isImportable }) => isImportable),
    },
    allChanges: [...tableChanges, ...documentChanges],
    others: [
      ...newFiles
        .filter((item) => !relatedFiles.includes(item))
        .map(({ file, page }) => `${page.title}: ${file.title || "sem título"}`),
      ...noticeChanges.others,
      ...newLinks
        .filter((item) => !item.isRelated)
        .map(({ page, link }) => `${page.title}, link externo não aberto: ${link.title || "sem título"}`),
    ],
  };
}
