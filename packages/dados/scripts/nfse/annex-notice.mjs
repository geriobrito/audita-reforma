import { UnexpectedFormatError } from "../robot/fetcher.mjs";
import { formatUrl, toPlainTitle } from "../robot/text.mjs";
import { FOLDER_PAGES, toPageUrl } from "./sources.mjs";

export const NOTICE_PAGE_ID = "rtc";
const MAX_NOTICE_LENGTH = 1_000;

/**
 * Texto da página da RTC, fora das tabelas de arquivos, que cita o Anexo VIII. Hoje é o aviso de que
 * ele é um trabalho inicial. Texto vazio quer dizer que o aviso saiu, e isso também é mudança.
 */
export function readAnnexNotice(buffer) {
  const { blocks } = JSON.parse(buffer.toString("utf8"));
  const html = Object.values(blocks)
    .map((block) => (typeof block?.html === "string" ? block.html : ""))
    .join("\n");
  if (html.trim() === "") {
    throw new UnexpectedFormatError("a página veio sem texto");
  }
  const [first, ...rest] = html.split(/<table\b/i);
  return [first, ...rest.map((part) => part.split(/<\/table>/i).slice(1).join(" "))]
    .join("\n")
    .split(/<\/?(?:p|div|li|ul|ol|h[1-6]|section|br)\b[^<>]*>/i)
    .map((part) => toPlainTitle(part, MAX_NOTICE_LENGTH))
    .filter((text) => /anexo\s*VIII\b/i.test(text))
    .join(" ")
    .slice(0, MAX_NOTICE_LENGTH);
}

export function compareAnnexNotice(knownNotice, currentNotice) {
  if (currentNotice === knownNotice) {
    return [];
  }
  const page = FOLDER_PAGES.find(({ id }) => id === NOTICE_PAGE_ID);
  return [
    {
      id: "aviso-anexo-viii",
      revision: currentNotice === "" ? "retirado" : currentNotice,
      title: `Aviso de que o Anexo VIII é preliminar ${currentNotice === "" ? "saiu da página" : "mudou de texto"}`,
      lines: [
        `- **Endereço:** ${formatUrl(toPageUrl(page.path))}`,
        `- **Antes:** ${knownNotice || "sem aviso"}`,
        `- **Agora:** ${currentNotice || "sem aviso"}`,
        '- **O que depende dele:** as NBS `1.2201.11.00` e `1.2303.00.00` com o cClassTrib 200029 saem como "não conferido" porque o Anexo VIII é preliminar. Reabra a decisão C3 de `docs/fontes-correlacao-nfse.md`.',
      ],
    },
  ];
}
