import { UnexpectedFormatError } from "../robot/fetcher.mjs";
import { isInsideLocations } from "../robot/locations.mjs";
import { formatDate, formatUrl, toPlainTitle } from "../robot/text.mjs";
import { VALIDITY_NOTE } from "./law.mjs";
import { toIsoDate } from "./registry.mjs";

/** Ficha da LC 214/2025 nos dados abertos do Senado, com as normas que a alteraram. */
export const NORMS_PAGE = {
  id: "lc-214-senado",
  title: "Normas que alteraram a LC 214/2025 (Senado Federal)",
  url: "https://legis.senado.leg.br/dadosabertos/legislacao/40180341",
};

const NORMS_LOCATIONS = [{ host: "legis.senado.leg.br", path: "/dadosabertos/legislacao/40180341" }];
/** Dispositivos de que a CR109 depende. */
const RELATED_ARTICLES = new Set([129, 130, 138, 139, 141, 142]);
const RELATED_ANNEXES = new Set([2, 3, 9, 10, 11]);
const NO_DEVICE = "dispositivos não informados pelo Senado";
const MAX_LISTED_DEVICES = 15;

export function isNormsUrl(url) {
  return isInsideLocations(url, NORMS_LOCATIONS);
}

/** Artigo acrescentado, como o 130-A, conta com o artigo. Texto que o robô não reconhece também conta. */
export function isRelatedDevice(device) {
  const match = /^(Art\.|Anexo) (\d{1,4})(?!\d)/i.exec(device);
  if (match === null) {
    return true;
  }
  const isArticle = match[1].toLowerCase() === "art.";
  return (isArticle ? RELATED_ARTICLES : RELATED_ANNEXES).has(Number(match[2]));
}

const toText = (value) => toPlainTitle(String(value ?? ""));

function toList(value, name) {
  if (value === null || value === undefined) {
    return [];
  }
  if (typeof value !== "object") {
    throw new UnexpectedFormatError(`o campo ${name} está fora do formato`);
  }
  const items = value[name];
  if (items === undefined) {
    throw new UnexpectedFormatError(`a lista ${name} não foi encontrada`);
  }
  return Array.isArray(items) ? items : [items];
}

function parseDocument(buffer) {
  let content;
  try {
    content = JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new UnexpectedFormatError("a resposta não é JSON");
  }
  const [document, ...others] = toList(content?.DetalheDocumento?.documentos, "documento");
  const { tipo, numero } = document?.identificacao ?? {};
  if (others.length > 0 || tipo !== "LCP" || String(numero) !== "214") {
    throw new UnexpectedFormatError("a ficha não é a da LC 214/2025");
  }
  return document;
}

/**
 * Normas posteriores, uma vez cada, com os dispositivos ligados à CR109. As duas listas da ficha são
 * lidas porque nenhuma basta: decisão do STF, por exemplo, só aparece na de dispositivos.
 */
export function parseNorms(buffer) {
  const document = parseDocument(buffer);
  const norms = new Map();
  const add = (code, name, date, devices, isAlteration) => {
    if (!/^\d+$/.test(String(code ?? "")) || toText(name) === "") {
      throw new UnexpectedFormatError("uma norma da lista veio sem código ou sem nome");
    }
    const key = String(code);
    const norm = norms.get(key) ?? { code: key, name: toText(name), date: null, devices: new Map(), isAlteration: false };
    norm.date ??= toIsoDate(String(date ?? ""));
    norm.isAlteration ||= isAlteration;
    for (const [device, comment] of devices) {
      norm.devices.set(`${device}: ${comment}`, device);
    }
    norms.set(key, norm);
  };

  for (const vide of toList(document.vides, "vide")) {
    const devices = toList(vide.itens, "item").map((item) => [toText(item.dispositivo), toText(item.comentario)]);
    const isAlteration = /altera/i.test(String(vide.comentario ?? ""));
    add(vide.codnormaposterior, vide.nomeNormaPosterior, vide.datAssinatura, devices, isAlteration);
  }
  for (const { nomeDispositivo, refs } of toList(document.disps, "disp")) {
    const device = toText(String(nomeDispositivo ?? "").replace(/\[[^[\]]*\]\s*$/, ""));
    for (const ref of toList(refs, "ref")) {
      const date = /(\d{2}\/\d{2}\/\d{4})\s*$/.exec(String(ref.dispositivo ?? ""))?.[1];
      const comment = toText(String(ref.comentario ?? "").replace(/\s*\([^()]*\)\s*$/, ""));
      add(ref.codNormaPosterior, ref.dispositivo, date, [[device, comment]], false);
    }
  }
  if (norms.size === 0) {
    throw new UnexpectedFormatError("a ficha não traz nenhuma norma posterior");
  }
  return [...norms.values()].map(({ code, name, date, devices, isAlteration }) => {
    const related = [...devices].filter(([, device]) => isRelatedDevice(device)).map(([text]) => text);
    const isUnknown = isAlteration && devices.size === 0;
    return { code, name, date, related: isUnknown ? [NO_DEVICE] : related.sort() };
  });
}

function describeNorm({ code, name, date, related }) {
  const rest = related.length - MAX_LISTED_DEVICES;
  return {
    id: `norma:${code}`,
    revision: related.join("\n"),
    title: `LC 214/2025: ${name} atinge dispositivo ligado à CR109`,
    lines: [
      `- **Norma:** ${name}`,
      `- **Data:** ${date === null ? "não informada" : formatDate(date)}`,
      ...related.slice(0, MAX_LISTED_DEVICES).map((device) => `- **Dispositivo:** ${device}`),
      ...(rest > 0 ? [`- Mais ${rest} dispositivos ligados à CR109.`] : []),
      `- **Fonte:** ${formatUrl(NORMS_PAGE.url)}`,
      VALIDITY_NOTE,
    ],
  };
}

/** Só o que é ligado à CR109 vira aviso; o resto das alterações fica no resumo da execução. */
export function compareNorms(knownNorms, currentNorms) {
  const knownByCode = new Map(knownNorms.map((norm) => [norm.code, norm]));
  const changes = [];
  const others = [];
  for (const norm of currentNorms) {
    const registered = knownByCode.get(norm.code);
    if (norm.related.some((device) => !registered?.related.includes(device))) {
      changes.push(describeNorm(norm));
    } else if (registered === undefined) {
      others.push(norm.name);
    }
  }
  return { changes, others };
}

/** Norma já revisada que some da ficha indica resposta incompleta, e não revogação. */
export function findMissingNorm(knownNorms, currentNorms) {
  const codes = new Set(currentNorms.map(({ code }) => code));
  return knownNorms.find(({ code }) => !codes.has(code));
}
