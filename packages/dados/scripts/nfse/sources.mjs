/** Endereços oficiais acompanhados pelo robô da NFS-e nacional. */
export const PORTAL_ORIGIN = "https://www.gov.br";

/** Só estes endereços podem ser abertos: os domínios citados em docs/fontes-nfse.md. */
const ALLOWED_LOCATIONS = [
  { host: "www.gov.br", path: "/nfse/" },
  { host: "www.cgibs.gov.br", path: "/upload/arquivos/" },
];

const TECHNICAL_DOCS = "/nfse/pt-br/biblioteca/documentacao-tecnica";

export const FOLDER_PAGES = [
  { id: "documentacao-atual", title: "Documentação atual", path: `${TECHNICAL_DOCS}/documentacao-atual` },
  { id: "rtc", title: "RTC", path: `${TECHNICAL_DOCS}/rtc` },
  { id: "producao-restrita", title: "Produção restrita", path: `${TECHNICAL_DOCS}/producao-restrita` },
  {
    id: "atualizacoes",
    title: "Atualizações e implantações",
    path: `${TECHNICAL_DOCS}/atualizacoes-e-implantacoes`,
  },
];

export const SCHEDULE_PAGE = {
  id: "cronograma",
  title: "Cronograma das releases da NT 009",
  path: `${TECHNICAL_DOCS}/atualizacoes-e-implantacoes/cronograma-das-releases-da-nota-tecnica-009`,
};

export const NOTICES_PAGE = { id: "noticias", title: "Notícias", path: "/nfse/pt-br/noticias" };

/** O protocolo, o domínio, a porta e a pasta precisam ser os esperados. */
export function isAllowedUrl(url) {
  if (!URL.canParse(url)) {
    return false;
  }
  const { origin, hostname, pathname, username, password } = new URL(url);
  return ALLOWED_LOCATIONS.some(
    ({ host, path }) =>
      origin === `https://${host}` &&
      hostname === host &&
      pathname.startsWith(path) &&
      username === "" &&
      password === "",
  );
}

export function toPageUrl(path) {
  return `${PORTAL_ORIGIN}${path}`;
}

/** As páginas montam a lista por script; a API pública do próprio portal entrega o mesmo em JSON. */
export function toApiUrl(path) {
  const query = "b_size=500&metadata_fields=modified";
  return `${PORTAL_ORIGIN}${path.replace(/^\/nfse\//, "/nfse/++api++/")}?${query}`;
}

export function toDownloadUrl(fileUrl) {
  return new URL(fileUrl).hostname === "www.gov.br" ? `${fileUrl}/@@download/file` : fileUrl;
}

/**
 * Endereço de um link do portal sem consulta, âncora nem sufixo de visualização, ou null quando não
 * é um endereço da web. O protocolo http só é trocado por https nos domínios permitidos.
 */
export function normalizeLink(href, pagePath) {
  const base = `${PORTAL_ORIGIN}${pagePath}/`;
  if (!URL.canParse(href, base)) {
    return null;
  }
  const url = new URL(href, base);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return null;
  }
  const secure = `https://${url.host}${url.pathname}`;
  const origin = isAllowedUrl(secure) ? "https:" : url.protocol;
  return `${origin}//${url.host}${url.pathname.replace(/\/@@.*$/, "").replace(/\/+$/, "")}`;
}

export function readFileName(url) {
  const name = url.split("/").at(-1) ?? "";
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}
