const MAX_TITLE_LENGTH = 160;
const MAX_URL_LENGTH = 300;

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };

export function decodeEntities(text) {
  return text.replace(/&(?:#(\d{1,7})|([a-z]{2,6}));/gi, (entity, decimal, name) => {
    if (decimal === undefined) {
      return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
    }
    const codePoint = Number(decimal);
    return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
  });
}

/** Texto da página em uma linha, sem marcação HTML nem caracteres com efeito em Markdown. */
export function toPlainTitle(html, maxLength = MAX_TITLE_LENGTH) {
  return decodeEntities(html.replace(/<[^<>]*>/g, " "))
    .replace(/[`<>[\]|@\\*_#]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function toBrasiliaDate(timestamp) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(timestamp));
}

export function formatDate(isoDate) {
  return isoDate.split("-").reverse().join("/");
}

/** Endereço comum vira link; qualquer caractere fora do esperado sai como código, sem efeito. */
export function formatUrl(url) {
  const short = url.replace(/[`\s]/g, "").slice(0, MAX_URL_LENGTH);
  return /^https:\/\/[\w./%+~-]+$/.test(short) ? short : `\`${short}\``;
}

export function formatBytes(size) {
  return `${size.toLocaleString("pt-BR")} bytes`;
}
