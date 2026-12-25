import { formatBytes, formatDate, formatUrl } from "../robot/text.mjs";
import { formatInspection } from "./tables.mjs";
import { formatCode, toSafeText } from "./text.mjs";
import { NOTICES_PAGE, SCHEDULE_PAGE, TABLES_PAGE_ID, toFileUrl } from "./sources.mjs";
import { findPreviousVersion, parseDocument, parsePublished } from "./titles.mjs";

const MAX_SCHEDULE_LINES = 15;

/** O endereço do Portal tem "?" e "=": o identificador já foi validado, então pode virar link. */
const formatFileUrl = (id) => `<${toFileUrl(id)}>`;
const formatContent = ({ size, sha256 }) => `${formatBytes(size)}, SHA-256 \`${sha256}\``;
const formatPublished = (title) => {
  const published = parsePublished(title);
  return `- **Publicação:** ${published === null ? "não informada no título" : formatDate(published)}`;
};

/** Título sem a data, para reconhecer a mesma tabela em outra publicação. */
const toBaseTitle = (title) => title.replace(/\s*(?:-\s*)?\(?publicad[oa] em.*$/i, "").trim().toLowerCase();

/** Número e versão: nas tabelas, costumam estar só na descrição ou no nome do arquivo. */
function readDocument(file, fileName) {
  const candidates = [file.title, file.description ?? "", fileName?.replaceAll("_", ".") ?? ""].map(parseDocument);
  return candidates.find(({ version }) => version !== null) ?? candidates[0];
}

const formatVersion = ({ number, version }) =>
  version === null ? "não informada" : `${version}${number === null ? "" : ` (documento ${number})`}`;

const IMPORTED_TABLE_KEYS = {
  cst: "cst",
  cClassTrib: "cclasstrib",
  cCredPres: "ccredpres",
  pCBS: "pcbs",
  pRedutor: "predutor",
};

/** Trecho para o mantenedor conferir e colar em `sources.mjs`. O robô não o grava. */
function formatCatalogSnippet(file, { fileName, table }) {
  const { number, version } = readDocument(file, fileName);
  const pending = "PREENCHER";
  const quote = (value) => JSON.stringify(toSafeText(value ?? pending));
  const documentVersion = version === null ? pending : `IT ${number} v${version}`;
  const prefix = version === null ? pending : `nfe-it-${number.replace(".", "-")}-v${version}`;
  return [
    "- **Trecho para `packages/dados/scripts/sources.mjs`**, a conferir antes de usar:",
    "",
    "  ```js",
    `  sourceUrl: ${JSON.stringify(toFileUrl(file.id))},`,
    `  documentVersion: ${quote(documentVersion)},`,
    `  publishedAt: ${quote(parsePublished(file.title))},`,
    `  filename: ${quote(fileName)},`,
    "  tables: {",
    ...table.tables.map(
      (item) =>
        `    ${item.table}: { id: ${quote(`${prefix}-${IMPORTED_TABLE_KEYS[item.table]}`)}, sheetName: ${quote(item.sheetName)} },`,
    ),
    "  },",
    "  ```",
  ];
}

/** Arquivo que ainda não está na lista revisada: tabela, nota técnica, informe ou ato. */
export function describeNewFile(file, page, reading, { knownFiles, listedFiles }) {
  const content = reading.ok ? reading.value : null;
  const isTable = page.id === TABLES_PAGE_ID;
  const document = readDocument(file, content?.fileName);
  const previousVersion = isTable
    ? null
    : findPreviousVersion(document, [...knownFiles, ...listedFiles].map(({ title }) => title));
  const replaced = isTable
    ? knownFiles.find(({ title }) => toBaseTitle(title) === toBaseTitle(file.title))
    : undefined;

  const title = file.title || "sem título";
  let heading = `${isTable ? "Tabela nova" : "Documento novo"}: ${title}`;
  if (previousVersion !== null) {
    heading = `Versão nova: ${title} (antes, v${previousVersion})`;
  } else if (replaced !== undefined) {
    heading = `Tabela publicada em endereço novo: ${title}`;
  }

  return {
    id: `arquivo:${file.id}`,
    revision: content === null ? null : content.sha256,
    title: heading,
    lines: [
      `- **Endereço:** ${formatFileUrl(file.id)}`,
      `- **Página:** ${page.title}${file.isCurrent ? "" : ", já fora da seção em vigor"}`,
      `- **Nome do arquivo:** ${content?.fileName ? formatCode(content.fileName) : "não informado"}`,
      `- **Versão:** ${formatVersion(document)}`,
      ...(previousVersion === null ? [] : [`- **Versão anterior:** ${previousVersion}`]),
      ...(replaced === undefined
        ? []
        : [`- **Publicação anterior:** ${replaced.title}, ${formatFileUrl(replaced.id)}`]),
      formatPublished(file.title),
      `- **Conteúdo:** ${content === null ? `não baixado (${reading.message})` : formatContent(content)}`,
      ...(isTable && content !== null ? formatInspection(content.table) : []),
      ...(isTable && content !== null && content.table.tables.length > 0
        ? formatCatalogSnippet(file, content)
        : []),
    ],
  };
}

/** Conteúdo trocado sem mudar o endereço. `proposal` diz o que o robô fará com a tabela importada. */
export function describeChangedFile(file, page, content, { proposal } = {}) {
  return {
    id: `conteudo:${file.id}`,
    revision: content.sha256,
    title: `Arquivo diferente no mesmo endereço: ${file.title}`,
    lines: [
      `- **Endereço:** ${formatFileUrl(file.id)}`,
      `- **Página:** ${page.title}`,
      `- **Nome do arquivo:** ${content.fileName ? formatCode(content.fileName) : "não informado"}`,
      `- **Versão:** ${formatVersion(readDocument(file, content.fileName))}`,
      `- **Registrado:** ${formatContent(file)}`,
      `- **Agora:** ${formatContent(content)}`,
      ...(page.id === TABLES_PAGE_ID ? formatInspection(content.table) : []),
      ...(proposal === undefined ? [] : [`- **Pull request:** ${proposal}`]),
    ],
  };
}

export function describeRenamedFile(known, file, page) {
  return {
    id: `titulo:${file.id}`,
    revision: file.title,
    title: `Título alterado: ${file.title}`,
    lines: [
      `- **Endereço:** ${formatFileUrl(file.id)}`,
      `- **Página:** ${page.title}`,
      `- **Antes:** ${known.title}`,
      `- **Agora:** ${file.title}`,
    ],
  };
}

export function describeWithdrawnFile(known, listed, page, { usedByPackage = null } = {}) {
  const place = listed === undefined ? "não aparece mais na página" : "passou para a seção dos que não vigoram";
  return {
    id: `retirado:${known.id}`,
    revision: listed === undefined ? "ausente" : "expirado",
    title: `${page.id === TABLES_PAGE_ID ? "Tabela retirada" : "Documento retirado"} da seção em vigor: ${known.title}`,
    lines: [
      `- **Endereço:** ${formatFileUrl(known.id)}`,
      `- **Página:** ${page.title}`,
      `- **Situação:** ${place}`,
      ...(usedByPackage === null
        ? []
        : [`- **Atenção:** o pacote ainda usa este arquivo (${usedByPackage}).`]),
    ],
  };
}

export function describeExternalLink({ url, title }, page) {
  const text = url.replace(/[`\s<>]/g, "").slice(0, 300);
  return {
    id: `externo:${url}`,
    revision: title,
    title: `Link para fora dos domínios oficiais: ${title || "sem título"}`,
    lines: [
      // Em código, o endereço não vira link nem menção.
      `- **Endereço:** \`${text}\``,
      `- **Página:** ${page.title}`,
      "- **O robô não abriu nem baixou este endereço.** Confira antes de acessar.",
    ],
  };
}

export function describeNotice(notice, { isChanged }) {
  return {
    id: `aviso:${notice.id}`,
    revision: notice.sha256,
    title: `${isChanged ? "Aviso com texto alterado" : "Aviso novo"}: ${notice.title || "sem título"}`,
    lines: [
      `- **Endereço:** <${NOTICES_PAGE.url}#${notice.id}>`,
      `- **Publicação:** ${formatDate(notice.published)}`,
      ...(isChanged ? [`- **SHA-256 do texto:** \`${notice.sha256}\``] : []),
    ],
  };
}

/** Diferença do cronograma por linha: cada linha de tabela traz a data da própria seção. */
export function compareSchedule(knownLines, currentLines, sha256) {
  const before = new Set(knownLines);
  const now = new Set(currentLines);
  const removed = [...before].filter((line) => !now.has(line));
  const added = [...now].filter((line) => !before.has(line));
  if (removed.length === 0 && added.length === 0) {
    return [];
  }
  const list = (label, lines) => {
    const rest = lines.length - MAX_SCHEDULE_LINES;
    return lines.length === 0
      ? []
      : [
          `- **${label}:**`,
          ...lines.slice(0, MAX_SCHEDULE_LINES).map((line) => `  - ${formatCode(line, 400)}`),
          ...(rest > 0 ? [`  - e mais ${rest} linhas`] : []),
        ];
  };
  return [
    {
      id: "cronograma",
      revision: sha256,
      title: "Cronograma da Receita Federal alterado",
      lines: [
        `- **Endereço:** ${formatUrl(SCHEDULE_PAGE.url)}`,
        ...list("Saiu", removed),
        ...list("Entrou", added),
      ],
    },
  ];
}
