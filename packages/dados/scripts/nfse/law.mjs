import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { sha256Buffer } from "../parsers.mjs";
import { UnexpectedFormatError } from "../robot/fetcher.mjs";
import { isInsideLocations } from "../robot/locations.mjs";
import { formatUrl, toPlainTitle } from "../robot/text.mjs";

export const NBS_LISTS_PATH = fileURLToPath(new URL("../../src/nbs-lists.ts", import.meta.url));

/** Endereço único: nenhum outro ato do Planalto pode ser aberto, nem por redirecionamento. */
export const LAW_PAGE = {
  id: "lc-214-planalto",
  title: "LC 214/2025 no Planalto",
  url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm",
};

const LAW_LOCATIONS = [{ host: "www.planalto.gov.br", path: "/ccivil_03/leis/lcp/lcp214.htm" }];
const EXCERPT_ENTRY =
  /id: "(lc-214-2025-[a-z0-9-]+)",\s*title: "([^"]+)",\s*sourceUrl: `\$\{LC_214\}#((?:anexo|art)\d+)`,[^}]*?excerptSha256: "([0-9a-f]{64})"/g;
const MAX_LISTED_ROWS = 10;
const MAX_ROW_LENGTH = 240;

export function isLawUrl(url) {
  return isInsideLocations(url, LAW_LOCATIONS);
}

/**
 * Trechos da CR109 e o hash de cada um, como estão em `src/nbs-lists.ts`. O arquivo é lido como texto
 * porque o robô roda sem instalar nem compilar o projeto. Trecho fora do formato interrompe a leitura.
 */
export function parseRegisteredExcerpts(source) {
  const excerpts = [...source.matchAll(EXCERPT_ENTRY)].map(([, id, title, anchor, sha256]) => ({
    id,
    title,
    anchor,
    sha256,
    url: `${LAW_PAGE.url}#${anchor}`,
  }));
  if (excerpts.length === 0 || excerpts.length !== source.match(/excerptSha256:/g)?.length) {
    throw new Error("packages/dados/src/nbs-lists.ts tem trecho da lei fora do formato esperado.");
  }
  return excerpts;
}

export function readRegisteredExcerpts() {
  return parseRegisteredExcerpts(fs.readFileSync(NBS_LISTS_PATH, "utf8"));
}

const NAMED = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  ordm: "º",
  ordf: "ª",
  sect: "§",
  ndash: "–",
  mdash: "—",
  ldquo: "“",
  rdquo: "”",
  lsquo: "‘",
  rsquo: "’",
};
/** Letras acentuadas do Latin-1, na ordem dos códigos 192 a 255. */
const LATIN_NAMES =
  "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml";
const ENTITIES = new Map([
  ...Object.entries(NAMED),
  ...LATIN_NAMES.split(" ").map((name, index) => [name, String.fromCharCode(192 + index)]),
]);

function decodeEntities(text) {
  return text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]{2,8}));/gi, (entity, hex, decimal, name) => {
    if (name !== undefined) {
      return ENTITIES.get(name) ?? entity;
    }
    const codePoint = hex === undefined ? Number(decimal) : Number.parseInt(hex, 16);
    return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
  });
}

/** O Planalto usa windows-1252 sem declarar. Se um dia passar a UTF-8, os acentos continuam certos. */
function decodePage(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

function removeComments(html) {
  const [first, ...rest] = html.split("<!--");
  const visible = rest.map((part) => {
    const end = part.indexOf("-->");
    return end === -1 ? "" : part.slice(end + 3);
  });
  return [first, ...visible].join(" ");
}

/** O texto revogado continua na página, tachado: ele sai, e fica só a redação atual. */
function removeStruckText(html) {
  let depth = 0;
  return html
    .split(/(<\/?(?:strike|s|del)\b[^<>]*>)/i)
    .map((part, index) => {
      if (index % 2 === 0) {
        return depth > 0 ? "" : part;
      }
      depth = Math.max(0, depth + (part.startsWith("</") ? -1 : 1));
      return " ";
    })
    .join("");
}

/** Texto em uma linha. Marcação de estilo no meio da palavra não vira espaço. */
function toText(html) {
  return decodeEntities(
    html.replace(/<\/?(?:a|span|b|i|u|font|strong|em|sup|sub)\b[^<>]*>/gi, "").replace(/<[^<>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/** Conteúdo de cada elemento, por divisão simples: não degrada com HTML malformado. */
function splitElements(html, openTag, closeTag) {
  return html
    .split(openTag)
    .slice(1)
    .map((chunk) => chunk.slice(chunk.indexOf(">") + 1).split(closeTag)[0]);
}

function findAnchors(html) {
  return [...html.matchAll(/<a\b[^<>]*\bname\s*=\s*["']?((?:anexo|art)\d+[a-z]?)["']?(?=[\s>])/gi)].map(
    ({ 1: name, index }) => ({ name: name.toLowerCase(), index }),
  );
}

/** Do começo do anexo ou artigo até o próximo do mesmo tipo. */
function sliceExcerpt(html, anchors, anchor) {
  const position = anchors.findIndex(({ name }) => name === anchor);
  if (position === -1) {
    throw new UnexpectedFormatError("o trecho não foi encontrado na página");
  }
  const kind = anchor.replace(/\d+$/, "");
  const next = anchors.slice(position + 1).find(({ name }) => name.startsWith(kind) && name !== anchor);
  return removeStruckText(html.slice(anchors[position].index, next?.index));
}

function readAnnexRows(html) {
  const rows = splitElements(html, /<table\b/i, /<\/table>/i)
    .flatMap((table) => splitElements(table, /<tr\b/i, /<\/tr>/i))
    .map((row) => splitElements(row, /<t[dh]\b/i, /<\/t[dh]>/i).map(toText).join(" | "));
  if (rows.length === 0) {
    throw new UnexpectedFormatError("o anexo veio sem tabela");
  }
  return rows;
}

/** Só o inciso I do art. 141, que é o trecho registrado. */
function readFirstItem(html) {
  const item = splitElements(html, /<p\b/i, /<\/p>/i)
    .map(toText)
    .find((text) => /^I\s*[-–—]/.test(text));
  if (item === undefined) {
    throw new UnexpectedFormatError("o inciso I não foi encontrado no artigo");
  }
  return [item];
}

export function hashRows(rows) {
  return sha256Buffer(Buffer.from(rows.join("\n"), "utf8"));
}

/**
 * Lê só os trechos registrados. O resto da página não entra na conta, inclusive o script de segurança
 * que muda a cada acesso. Trecho que não pôde ser lido é falha dele, e não ausência de mudança.
 */
export function parseLawPage(buffer, excerpts) {
  // Antes de tudo: âncora dentro de comentário não aparece na página e não pode marcar um trecho.
  const html = removeComments(decodePage(buffer));
  const anchors = findAnchors(html);
  if (anchors.length === 0) {
    throw new UnexpectedFormatError("a página não traz o texto da lei");
  }
  return new Map(
    excerpts.map(({ id, anchor }) => {
      try {
        const segment = sliceExcerpt(html, anchors, anchor);
        const rows = anchor.startsWith("anexo") ? readAnnexRows(segment) : readFirstItem(segment);
        return [id, { ok: true, rows, sha256: hashRows(rows) }];
      } catch (error) {
        const message = error instanceof UnexpectedFormatError ? error.message : "conteúdo não reconhecido";
        return [id, { ok: false, message }];
      }
    }),
  );
}

function listRows(label, rows) {
  if (rows.length === 0) {
    return [];
  }
  const rest = rows.length - MAX_LISTED_ROWS;
  return [
    `- **${label}:** ${rows.length}`,
    ...rows.slice(0, MAX_LISTED_ROWS).map((row) => `  - ${toPlainTitle(row, MAX_ROW_LENGTH) || "linha vazia"}`),
    ...(rest > 0 ? [`  - Mais ${rest}, não listadas aqui.`] : []),
  ];
}

export const VALIDITY_NOTE =
  "- **Vigência:** o robô não a interpreta. Confira no texto da norma a partir de quando vale.";

/** Compara o hash de cada trecho com o do pacote; `knownRows` serve só para mostrar o que mudou. */
export function compareExcerpts(excerpts, readings, knownRows) {
  return excerpts.flatMap((excerpt) => {
    const current = readings.get(excerpt.id);
    if (current === undefined || !current.ok || current.sha256 === excerpt.sha256) {
      return [];
    }
    const before = knownRows[excerpt.id] ?? [];
    const removed = before.filter((row) => !current.rows.includes(row));
    const added = current.rows.filter((row) => !before.includes(row));
    return [
      {
        id: `lei:${excerpt.id}`,
        revision: current.sha256,
        title: `${excerpt.title}: texto alterado no Planalto (CR109)`,
        lines: [
          `- **Endereço:** ${formatUrl(excerpt.url)}`,
          ...listRows("Linhas que saíram", removed),
          ...listRows("Linhas que entraram", added),
          ...(removed.length + added.length === 0 ? ["- **Linhas:** as mesmas, em outra ordem ou repetidas."] : []),
          `- **SHA-256 do trecho:** antes \`${excerpt.sha256}\`, agora \`${current.sha256}\``,
          VALIDITY_NOTE,
        ],
      },
    ];
  });
}
