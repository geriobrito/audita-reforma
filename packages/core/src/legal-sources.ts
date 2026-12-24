import { getManifest } from "@audita-reforma/dados";

/**
 * Links das citações legais. As URLs vêm só desta lista e do manifesto de packages/dados, nunca do
 * XML da nota. Citação fora da lista continua como texto: não se monta URL sem conferir.
 * Endereços abertos e conferidos em 22 e 23/12/2026.
 */

/** O que o link entrega: página que abre no navegador ou arquivo que ele baixa. */
export type LegalSourceFormat = "page" | "pdf" | "spreadsheet";

export interface LegalSourceLink {
  readonly url: string;
  readonly format: LegalSourceFormat;
}

export interface LegalCitationPart {
  readonly text: string;
  /** Ausente quando o trecho não cita fonte ou quando a fonte não tem endereço oficial estável. */
  readonly link?: LegalSourceLink;
}

/** Únicos domínios para os quais uma citação pode apontar. */
export const OFFICIAL_SOURCE_HOSTS: readonly string[] = [
  "www.planalto.gov.br",
  "www.nfe.fazenda.gov.br",
  "legis.senado.leg.br",
  "www.gov.br",
];

/** Portal da NFS-e: só páginas. Os arquivos mudam de nome a cada versão e não viram link. */
const NFSE_PORTAL = "https://www.gov.br/nfse/pt-br";
const NFSE_LIBRARY = `${NFSE_PORTAL}/biblioteca/documentacao-tecnica`;
/** Página que lista cada documento da NFS-e citado. */
const NFSE_DOCUMENTS: Readonly<Record<string, string>> = {
  "Anexo I": `${NFSE_LIBRARY}/documentacao-atual`,
  "Anexo VIII": `${NFSE_LIBRARY}/rtc`,
  "NT 007": `${NFSE_LIBRARY}/rtc`,
  "NT 009": `${NFSE_LIBRARY}/rtc`,
  "Cronograma da NT 009": `${NFSE_LIBRARY}/atualizacoes-e-implantacoes/cronograma-das-releases-da-nota-tecnica-009`,
};
/** Comunicados do Comitê Gestor da NFS-e, pela data. Os endereços são os do portal, sem correção. */
const NFSE_NOTICES: Readonly<Record<string, string>> = {
  "07/08/2026": `${NFSE_PORTAL}/noticias/cgnfs-e-orienta-sobre-os-prazos-para%20destaque-de-ibs-cbs-nas-notas-fiscais-de-servico`,
  "29/10/2026": `${NFSE_PORTAL}/noticias/nfs-e-nacional-confira-oas-rientacoes-sobre-leiaute-em-producao-regras-de-preenchimento-de-ibs-cbs-e-status-da-nota-tecnica-009`,
};

const LC_214_URL = "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm";
const LC_214_LAST_ARTICLE = 544;
/** Leis citadas inteiras. O art. 174 da LC 227/2026 reúne as mudanças na LC 214/2025. */
const OTHER_LAWS: Readonly<Record<string, string>> = {
  "LC 116/2003": "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm",
  "LC 227/2026": "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp227.htm#art174",
};

/** Artigos que a página do Planalto traz sem âncora própria. */
const ARTICLES_WITHOUT_ANCHOR: ReadonlySet<number> = new Set([
  371, 373, 374, 375, 376, 377, 383, 385, 386, 387, 388, 389, 390, 391, 393, 394, 395, 396, 397,
  398, 399, 400, 401, 402, 404, 405, 409, 410, 411, 412, 413, 415, 416, 417, 419, 421, 422, 423,
  424, 425, 426, 427, 428, 429, 435, 436, 437, 438, 476, 477, 478, 479, 488, 489,
]);

/** Artigos com letra (341-F) que têm âncora própria. */
const LETTERED_ARTICLE_ANCHORS: ReadonlySet<string> = new Set([
  "art7a", "art81a", "art98a", "art98b", "art218a", "art219a", "art323a", "art323b", "art323c",
  "art323d", "art323e", "art323f", "art323g", "art323h", "art323i", "art323j", "art323k",
  "art323l", "art323m", "art327a", "art341a", "art341b", "art341c", "art341d", "art341e",
  "art341f", "art341g", "art341h", "art471a", "art471b", "art471c", "art471d", "art471e",
  "art471f", "art482a", "art493a",
]);

const portalFile = (id: string): string =>
  `https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=${id}`;

/** O Portal dá um endereço a cada versão: só a versão conferida vira link. */
const TECHNICAL_NOTES: Readonly<Record<string, { readonly version: string; readonly url: string }>> =
  {
    "2025.002": { version: "1.61", url: portalFile("YtdheW9Fohk=") },
    "2026.005": { version: "1.01", url: portalFile("zSgnErINMF8=") },
  };

/** Atos Conjuntos RFB/CGIBS de 2026, na publicação do DOU que o Portal da NF-e distribui. */
const JOINT_ACTS: Readonly<Record<string, string>> = {
  "4": portalFile("esD6zF5PwcE="),
  "7": portalFile("fbGtSAqS8Qo="),
  "12": portalFile("twppWb2SCpo="),
};

/** Texto integral no Senado. O manifesto guarda o PDF do DOU, com o hash. */
const SENATE_RESOLUTION_61_URL = "https://legis.senado.leg.br/norma/44612226/publicacao/44616287";

const ARTICLE = String.raw`\d{1,3}[º°]?(?:-[A-Z])?(?![\dA-Za-z]|-[A-Za-z])`;
const CITATION = new RegExp(
  [
    String.raw`LC 214/2025(?<open>, | \()(?<word>[Aa]rts?\. )(?<articles>${ARTICLE}(?:(?:, | e )${ARTICLE})*)`,
    String.raw`NT (?<note>\d{4}\.\d{3})(?: v(?<noteVersion>\d+\.\d+))?(?![\dA-Za-z]|\.\d| v\d)`,
    String.raw`(?<report>IT \d{4}\.\d{3} v\d+\.\d+)(?![\dA-Za-z]|\.\d)`,
    String.raw`Ato Conjunto (?:RFB/CGIBS )?nº (?<act>\d+)/2026`,
    String.raw`(?<nfseDocument>${Object.keys(NFSE_DOCUMENTS).join("|")}) da NFS-e`,
    String.raw`(?<law>${Object.keys(OTHER_LAWS).join("|")})`,
    String.raw`Comunicado do CGNFS-e de (?<nfseNotice>\d{2}/\d{2}/\d{4})`,
    String.raw`(?<resolution>Resolução do Senado Federal nº 61, de 2026)`,
  ].join("|"),
  "g",
);

function findArticleUrl(article: string): string | null {
  const [, digits = "", letter = ""] = /^(\d+)[º°]?(?:-([A-Z]))?$/.exec(article) ?? [];
  const number = Number(digits);
  const anchor = `art${digits}${letter.toLowerCase()}`;
  const hasAnchor =
    letter !== ""
      ? LETTERED_ARTICLE_ANCHORS.has(anchor)
      : number >= 1 && number <= LC_214_LAST_ARTICLE && !ARTICLES_WITHOUT_ANCHOR.has(number);
  return hasAnchor ? `${LC_214_URL}#${anchor}` : null;
}

function createPart(text: string, url: string | null, format: LegalSourceFormat): LegalCitationPart {
  return url === null ? { text } : { text, link: { url, format } };
}

/** "LC 214/2025, arts. 372 e 473" vira um link por artigo; o primeiro leva o nome da lei. */
function splitArticles(open: string, word: string, articles: string): LegalCitationPart[] {
  // "art. 472, 3" não é lista: só "arts." enumera artigos.
  const isList = word.toLowerCase() === "arts. ";
  const [first = "", ...rest] = articles.split(/(, | e )/);
  const isInParentheses = open === " (";
  const parts: LegalCitationPart[] = [
    ...(isInParentheses ? [{ text: `LC 214/2025${open}` }] : []),
    createPart(
      `${isInParentheses ? "" : `LC 214/2025${open}`}${word}${first}`,
      findArticleUrl(first),
      "page",
    ),
  ];
  for (const piece of rest) {
    parts.push(createPart(piece, isList ? findArticleUrl(piece) : null, "page"));
  }
  return parts;
}

function findNoteUrl(note: string, version: string | undefined): string | null {
  const known = TECHNICAL_NOTES[note];
  return known && (version === undefined || version === known.version) ? known.url : null;
}

function findTableUrl(documentVersion: string): string | null {
  const entry = getManifest().entries.find((item) => item.documentVersion === documentVersion);
  return entry?.sourceUrl ?? null;
}

function resolveCitation(match: RegExpExecArray): LegalCitationPart[] {
  const text = match[0];
  const groups = match.groups ?? {};
  const { open, word, articles, note, noteVersion, report, act } = groups;
  const { nfseDocument, nfseNotice, law } = groups;
  if (articles !== undefined) {
    return splitArticles(open ?? "", word ?? "", articles);
  }
  if (note !== undefined) {
    return [createPart(text, findNoteUrl(note, noteVersion), "pdf")];
  }
  if (report !== undefined) {
    return [createPart(text, findTableUrl(report), "spreadsheet")];
  }
  if (act !== undefined) {
    return [createPart(text, JOINT_ACTS[act] ?? null, "pdf")];
  }
  if (nfseDocument !== undefined) {
    return [createPart(text, NFSE_DOCUMENTS[nfseDocument] ?? null, "page")];
  }
  if (law !== undefined) {
    return [createPart(text, OTHER_LAWS[law] ?? null, "page")];
  }
  if (nfseNotice !== undefined) {
    return [createPart(text, NFSE_NOTICES[nfseNotice] ?? null, "page")];
  }
  return [createPart(text, SENATE_RESOLUTION_61_URL, "page")];
}

/**
 * Separa um texto em trechos, com o link da fonte oficial em cada citação que tem um. Os trechos,
 * juntos, formam exatamente o texto recebido.
 */
export function splitLegalCitations(text: string): readonly LegalCitationPart[] {
  const parts: LegalCitationPart[] = [];
  let position = 0;
  for (const match of text.matchAll(CITATION)) {
    if (match.index > position) {
      parts.push({ text: text.slice(position, match.index) });
    }
    parts.push(...resolveCitation(match));
    position = match.index + match[0].length;
  }
  if (position < text.length) {
    parts.push({ text: text.slice(position) });
  }
  return parts;
}
