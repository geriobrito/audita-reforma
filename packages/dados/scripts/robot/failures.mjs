import { joinLines, mergeItems } from "./items.mjs";
import { formatUrl } from "./text.mjs";

const FAILURE_TITLES = {
  access: "sem acesso",
  format: "formato não reconhecido",
  blocked: "download recusado",
};

/** `detail` ajuda a investigar, mas não conta como novidade: pode mudar a cada execução. */
export function formatFailure({ source, url, message, detail }) {
  return `- ${source}: ${message}${detail === undefined ? "" : `; ${detail}`}. ${formatUrl(url)}`;
}

/** Queda de rede vira um item por domínio; problema de formato ou recusa, um item por fonte. */
export function toFailureItems(failures) {
  const items = new Map();
  for (const failure of failures) {
    const { kind, host, source, url, message } = failure;
    const isAccess = kind === "access";
    const id = isAccess ? `acesso:${host}` : `${kind}:${url}`;
    const item = items.get(id) ?? {
      id,
      revision: isAccess ? "sem acesso" : message,
      title: `${isAccess ? host : source}: ${FAILURE_TITLES[kind] ?? "falha"}`,
      lines: [],
    };
    item.lines.push(formatFailure(failure));
    items.set(id, item);
  }
  return [...items.values()];
}

export const CRASHED_ITEM = {
  id: "execucao",
  revision: "interrompida",
  title: "A verificação não terminou",
  lines: ["- O job de verificação falhou ou passou do tempo. Nenhuma fonte foi dada como conferida."],
};

/** Texto da issue de acesso; `sources` completa a frase "fontes oficiais …". */
export function formatFailureBody({ robot, sources, scriptsPath, accessHint = "", items, runUrl, previousBody }) {
  return mergeItems(robot, items, previousBody, (current, earlier, marker) =>
    joinLines([
      `O robô não conseguiu conferir todas as fontes oficiais ${sources}. **Isto não é aviso de versão nova.**`,
      "",
      `Última execução com falha: ${runUrl}`,
      "",
      "### Falhas",
      "",
      ...current.flatMap((item) => [item, ""]),
      ...(earlier.length > 0
        ? ["### Avisadas antes e não vistas nesta execução", "", ...earlier.flatMap((item) => [item, ""])]
        : []),
      "### O que fazer",
      "",
      `1. **Sem acesso:** abra o endereço no navegador. Se o site estiver fora do ar, basta esperar a próxima execução.${accessHint}`,
      `2. **Formato não reconhecido:** confira a página à mão, porque pode haver mudança ainda não avisada. Depois, ajuste \`${scriptsPath}\`.`,
      "3. O robô fecha esta issue quando uma execução completa ler todas as fontes.",
      "",
      marker,
    ]),
  );
}
