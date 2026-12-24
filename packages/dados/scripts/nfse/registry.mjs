import { NOTICES_PAGE, isAllowedUrl, toPageUrl } from "./sources.mjs";

const DOCUMENT_ROW =
  /^\| ([^|]+) \| ([^|]+) \| ([A-Z]): `([^`|]+)` \| ([\d.]+) \| `([0-9a-f]{64})` \|$/;
const RELEASE_ROW =
  /^\| Release (\d+) \| (\d{2}\/\d{2}\/\d{4}), (implantada|prevista) \| (\d{2}\/\d{2}\/\d{4}), (implantada|prevista) \|$/;
const BASE_LINE = /^Base ([A-Z]): `([^`]+)`/;

export function toIsoDate(brazilianDate) {
  const [day, month, year] = brazilianDate.split("/");
  const iso = `${year}-${month}-${day}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(iso) ? iso : null;
}

function toStage(date, status, line) {
  const iso = toIsoDate(date);
  if (iso === null) {
    throw new Error(`Data inválida em docs/fontes-nfse.md: ${line}`);
  }
  return { date: iso, deployed: status === "implantada" };
}

/**
 * Lê de docs/fontes-nfse.md o que está registrado: documentos com hash, cronograma das releases e
 * comunicados. Linha fora do formato interrompe a leitura, para nenhum documento sair da
 * conferência sem aviso.
 */
export function parseRegistry(markdown) {
  const bases = new Map();
  const documents = [];
  const releases = [];
  const notices = new Set();

  for (const line of markdown.split(/\r?\n/)) {
    const base = BASE_LINE.exec(line);
    if (base !== null) {
      bases.set(base[1], base[2]);
    }

    const document = DOCUMENT_ROW.exec(line);
    if (document !== null) {
      const [, title, published, baseId, path, size, sha256] = document;
      const url = `${bases.get(baseId) ?? ""}${path}`;
      if (!isAllowedUrl(url)) {
        throw new Error(`Endereço fora dos domínios permitidos em docs/fontes-nfse.md: ${line}`);
      }
      documents.push({ title, published, url, size: Number(size.replaceAll(".", "")), sha256 });
    } else if (/^\|.*(?:\| [A-Z]: `|`[0-9a-f]{64}`)/.test(line)) {
      throw new Error(`Linha de documento fora do formato em docs/fontes-nfse.md: ${line}`);
    }

    const release = RELEASE_ROW.exec(line);
    if (release !== null) {
      releases.push({
        release: Number(release[1]),
        restricted: toStage(release[2], release[3], line),
        production: toStage(release[4], release[5], line),
      });
    } else if (/^\| Release \d/.test(line)) {
      throw new Error(`Linha do cronograma fora do formato em docs/fontes-nfse.md: ${line}`);
    }

    for (const [, href] of line.matchAll(/\]\((https:[^)\s]+)\)/g)) {
      if (href.startsWith(`${toPageUrl(NOTICES_PAGE.path)}/`)) {
        notices.add(new URL(href).href);
      }
    }
  }

  if (documents.length === 0 || releases.length === 0 || notices.size === 0) {
    throw new Error("docs/fontes-nfse.md sem documentos, cronograma ou comunicados registrados.");
  }
  if (new Set(documents.map(({ url }) => url)).size !== documents.length) {
    throw new Error("docs/fontes-nfse.md registra o mesmo endereço mais de uma vez.");
  }
  return { documents, releases, notices: [...notices] };
}
