import { getManifest } from "@audita-reforma/dados";
import { SOURCES } from "./rules/registry/sources.js";

/**
 * Links das citações legais. As URLs vêm só do registro de fontes e do manifesto de packages/dados,
 * nunca do XML da nota. Citação fora destas listas continua como texto: não se monta URL sem conferir.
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
  "www.cgibs.gov.br",
];

/** Página que lista cada documento da NFS-e citado. Os arquivos não viram link. */
const NFSE_DOCUMENTS: Readonly<Record<string, string>> = {
  "Anexo I": SOURCES.nfseAnnexI.url,
  "Anexo VIII": SOURCES.nfseReformDocuments.url,
  "NT 007": SOURCES.nfseReformDocuments.url,
  "NT 009": SOURCES.nfseReformDocuments.url,
  "Cronograma da NT 009": SOURCES.nfseSchedule.url,
};
/** Comunicados do Comitê Gestor da NFS-e, pela data. */
const NFSE_NOTICES: Readonly<Record<string, string>> = {
  "07/08/2026": SOURCES.nfseNotice0807.url,
  "29/10/2026": SOURCES.nfseNotice1029.url,
};

/** Comunicados da Receita Federal com o Comitê Gestor do IBS, pela data. */
const JOINT_NOTICES: Readonly<Record<string, string>> = {
  "23/12/2026": SOURCES.jointNotice1223.url,
};

/** Anexos da LC 214/2025 citados, com a âncora que a página do Planalto dá a cada um. */
const LC_214_ANNEXES: Readonly<Record<string, string>> = {
  II: "anexo2",
  III: "anexo3",
  IX: "anexo9",
  X: "anexo10",
  XI: "anexo11",
};
const LC_214_LAST_ARTICLE = 544;
/** Leis citadas inteiras. */
const OTHER_LAWS: Readonly<Record<string, string>> = {
  "LC 116/2003": SOURCES.lc116.url,
  "LC 227/2026": SOURCES.lc227.url,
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

/** O Portal dá um endereço a cada versão: só a versão conferida vira link. */
const TECHNICAL_NOTES: Readonly<Record<string, { readonly version: string; readonly url: string }>> =
  { "2025.002": SOURCES.nt2025002, "2026.005": SOURCES.nt2026005 };

/**
 * Atos Conjuntos RFB/CGIBS de 2026, na publicação do DOU que o Portal da NF-e distribui. Os nº 6 e 27
 * apontam para o arquivo do CGIBS.
 */
const JOINT_ACTS: Readonly<Record<string, string>> = {
  "4": SOURCES.jointAct4.url,
  "6": SOURCES.jointAct6.url,
  "7": SOURCES.jointAct7.url,
  "12": SOURCES.jointAct12.url,
  "27": SOURCES.jointAct27.url,
};

/** Decretos de 2026, na página do Planalto. */
const DECREES: Readonly<Record<string, string>> = {
  "12.955": SOURCES.decree12955.url,
  "13.140": SOURCES.decree13140.url,
};
/** Resoluções do CGIBS de 2026, no arquivo do comitê. */
const CGIBS_RESOLUTIONS: Readonly<Record<string, string>> = {
  "6": SOURCES.cgibs6.url,
  "13": SOURCES.cgibs13.url,
};

const ARTICLE = String.raw`\d{1,3}[º°]?(?:-[A-Z])?(?![\dA-Za-z]|-[A-Za-z])`;
const CITATION = new RegExp(
  [
    String.raw`LC 214/2025(?<open>, | \()(?<word>[Aa]rts?\. )(?<articles>${ARTICLE}(?:(?:, | e )${ARTICLE})*)`,
    String.raw`LC 214/2025, Anexo (?<annex>[IVX]+)(?![\dA-Za-z])`,
    String.raw`NT (?<note>\d{4}\.\d{3})(?: v(?<noteVersion>\d+\.\d+))?(?![\dA-Za-z]|\.\d| v\d)`,
    String.raw`(?<report>IT \d{4}\.\d{3} v\d+\.\d+)(?![\dA-Za-z]|\.\d)`,
    String.raw`Ato Conjunto (?:RFB/CGIBS )?nº (?<act>\d+)/2026`,
    String.raw`Decreto nº (?<decree>\d{2}\.\d{3})/2026`,
    String.raw`Resolução CGIBS nº (?<cgibsResolution>\d+)/2026`,
    String.raw`(?<nfseDocument>${Object.keys(NFSE_DOCUMENTS).join("|")}) da NFS-e`,
    String.raw`(?<law>${Object.keys(OTHER_LAWS).join("|")})`,
    String.raw`Comunicado do CGNFS-e de (?<nfseNotice>\d{2}/\d{2}/\d{4})`,
    String.raw`Comunicado Conjunto RFB/CGIBS de (?<jointNotice>\d{2}/\d{2}/\d{4})`,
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
  return hasAnchor ? `${SOURCES.lc214.url}#${anchor}` : null;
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
  const { annex, nfseDocument, nfseNotice, jointNotice, law, decree, cgibsResolution } = groups;
  if (articles !== undefined) {
    return splitArticles(open ?? "", word ?? "", articles);
  }
  if (annex !== undefined) {
    const anchor = LC_214_ANNEXES[annex];
    return [createPart(text, anchor ? `${SOURCES.lc214.url}#${anchor}` : null, "page")];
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
  if (decree !== undefined) {
    return [createPart(text, DECREES[decree] ?? null, "page")];
  }
  if (cgibsResolution !== undefined) {
    return [createPart(text, CGIBS_RESOLUTIONS[cgibsResolution] ?? null, "pdf")];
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
  if (jointNotice !== undefined) {
    return [createPart(text, JOINT_NOTICES[jointNotice] ?? null, "page")];
  }
  return [createPart(text, SOURCES.senate61.url, "page")];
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
