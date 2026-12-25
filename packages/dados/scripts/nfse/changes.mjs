import { formatBytes, formatDate, formatUrl, toBrasiliaDate } from "../robot/text.mjs";
import { SCHEDULE_PAGE, readFileName, toPageUrl } from "./sources.mjs";

const STAGES = [
  { key: "production", label: "produção" },
  { key: "restricted", label: "produção restrita" },
];

/** Versão escrita no nome do arquivo, como em `nt-009-se-cgnfse-v1-02.pdf`; null se não houver. */
export function readVersion(url) {
  const match = /(?:^|[-_ .])v[-_ .]*(\d{1,2})[-_.](\d{1,2})(?:[-_.](\d{1,2}))?(?!\d)/i.exec(
    readFileName(url),
  );
  return match === null ? null : match.slice(1).filter((part) => part !== undefined).join(".");
}

const PRODUCTION_DATE_UNKNOWN = "- **Data de produção:** não informada na página do arquivo; veja o cronograma abaixo";

function formatModified(modified) {
  return modified
    ? `- **Atualizado no portal em:** ${formatDate(toBrasiliaDate(modified))}`
    : "- **Atualizado no portal em:** não informado";
}

/**
 * Toda mudança tem `id` (o que mudou) e `revision` (para quê). O par é a impressão digital que evita
 * repetir o aviso; `revision` null significa que o detalhe não pôde ser lido desta vez.
 */
export function compareDocuments(documents, readings, modifiedByUrl) {
  return documents.flatMap((document) => {
    const current = readings.get(document.url);
    if (current === undefined || (current.sha256 === document.sha256 && current.size === document.size)) {
      return [];
    }
    return [
      {
        id: `documento:${document.url}`,
        revision: current.sha256,
        title: `${document.title}: arquivo diferente no mesmo endereço`,
        lines: [
          `- **Endereço:** ${formatUrl(document.url)}`,
          `- **Versão registrada:** ${document.title} (publicação: ${document.published})`,
          formatModified(modifiedByUrl.get(document.url)),
          PRODUCTION_DATE_UNKNOWN,
          `- **Registrado:** ${formatBytes(document.size)}, SHA-256 \`${document.sha256}\``,
          `- **Agora:** ${formatBytes(current.size)}, SHA-256 \`${current.sha256}\``,
        ],
      },
    ];
  });
}

function describeStage(registered, current, today) {
  const now = formatDate(current.date);
  if (registered === undefined) {
    return `entrou no cronograma, com data de ${now}${current.deployed ? ", já implantada" : ""}`;
  }
  const before = formatDate(registered.date);
  if (current.deployed && !registered.deployed) {
    return `implantada em ${now}`;
  }
  if (!current.deployed && registered.deployed) {
    return `deixou de constar como implantada (data atual: ${now})`;
  }
  if (current.date !== registered.date) {
    const verb = current.date > registered.date ? "adiada" : "antecipada";
    return `${current.deployed ? "data corrigida" : verb} de ${before} para ${now}`;
  }
  return !current.deployed && current.date < today ? `prazo de ${now} venceu sem confirmação na página` : null;
}

export function compareReleases(registeredReleases, currentReleases, today) {
  const registeredByNumber = new Map(registeredReleases.map((item) => [item.release, item]));
  return currentReleases.flatMap((current) =>
    STAGES.flatMap(({ key, label }) => {
      const registered = registeredByNumber.get(current.release)?.[key];
      const stage = current[key];
      const description = describeStage(registered, stage, today);
      if (description === null) {
        return [];
      }
      const isOverdue = !stage.deployed && stage.date < today;
      const status = stage.deployed ? "implantada" : isOverdue ? "vencida" : "prevista";
      return [
        {
          id: `release:${current.release}:${key}`,
          revision: `${stage.date}:${status}`,
          title: `NT 009, Release ${current.release}, ${label}: ${description}`,
          lines: [
            `- **Endereço:** ${formatUrl(toPageUrl(SCHEDULE_PAGE.path))}`,
            `- **Data de ${label}:** ${formatDate(stage.date)} (${status})`,
            ...(isOverdue ? ["- **Atenção:** a data já passou e a página não diz que foi implantada."] : []),
            ...(current.release === 4 && key === "production"
              ? [
                  '- **Simples Nacional e MEI:** continuam como "não conferido" até a revisão do leiaute e das regras publicados.',
                ]
              : []),
          ],
        },
      ];
    }),
  );
}

export function describeNewFile(file, reading) {
  let content = `- **Conteúdo:** não baixado (${reading.message})`;
  if (reading.ok) {
    content = `- **Conteúdo:** ${formatBytes(reading.value.size)}, SHA-256 \`${reading.value.sha256}\``;
  }
  return {
    id: `arquivo:${file.url}`,
    revision: reading.ok ? reading.value.sha256 : null,
    title: `Arquivo novo: ${file.title || "sem título"}`,
    lines: [
      `- **Endereço:** ${formatUrl(file.url)}`,
      `- **Página:** ${file.page}`,
      `- **Versão pelo nome do arquivo:** ${readVersion(file.url) ?? "não informada"}`,
      formatModified(file.modified),
      PRODUCTION_DATE_UNKNOWN,
      content,
    ],
  };
}

export function describeNewNotice(notice) {
  return {
    id: `noticia:${notice.url}`,
    revision: "publicada",
    title: `Notícia nova: ${notice.title || "sem título"}`,
    lines: [
      `- **Endereço:** ${formatUrl(notice.url)}`,
      `- **Publicação:** ${notice.published ? formatDate(toBrasiliaDate(notice.published)) : "não informada"}`,
    ],
  };
}

export function compareNoticeTexts(knownHashes, readings) {
  return Object.entries(knownHashes).flatMap(([url, sha256]) => {
    const current = readings.get(url);
    if (current === undefined || current === sha256) {
      return [];
    }
    return [
      {
        id: `comunicado:${url}`,
        revision: current,
        title: "Comunicado registrado teve o texto alterado",
        lines: [
          `- **Endereço:** ${formatUrl(url)}`,
          `- **SHA-256 do texto:** antes \`${sha256}\`, agora \`${current}\``,
        ],
      },
    ];
  });
}
