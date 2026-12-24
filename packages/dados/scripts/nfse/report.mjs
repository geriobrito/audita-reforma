import { formatDate, formatUrl, toFingerprint } from "./changes.mjs";
import { SCHEDULE_PAGE, toPageUrl } from "./sources.mjs";

const MAX_BODY_LENGTH = 60_000;
const ANNOUNCED_MARKER = /<!-- robo-nfse:avisadas ([0-9a-z:, -]*) -->/;
const ITEM_BLOCK =
  /<!-- robo-nfse:item ([0-9a-f]{16}) -->\n([\s\S]*?)\n<!-- robo-nfse:fim -->/g;

const joinLines = (lines) => `${lines.join("\n")}\n`;

function parseAnnounced(body) {
  const tokens = (ANNOUNCED_MARKER.exec(body)?.[1] ?? "").split(",").filter(Boolean);
  const announced = new Map();
  for (const token of tokens) {
    const [id = "", revision = ""] = token.split(":");
    announced.set(id, new Set([...(announced.get(id) ?? []), revision]));
  }
  return announced;
}

function formatAnnounced(announced) {
  const tokens = [...announced].flatMap(([id, revisions]) => [...revisions].map((item) => `${id}:${item}`));
  return `<!-- robo-nfse:avisadas ${tokens.sort().join(",")} -->`;
}

/** Detalhe que faltava e agora foi lido não é novidade: a mudança em si já foi avisada. */
function isNew({ id, revision }, announced) {
  const revisions = announced.get(id);
  if (revisions === undefined) {
    return true;
  }
  return revision !== "sem-detalhe" && !revisions.has(revision) && !revisions.has("sem-detalhe");
}

/**
 * Compara os itens com o que a issue já avisou. Devolve o texto novo e só os itens inéditos: o
 * restante atualiza o texto sem comentário, porque editar uma issue não notifica ninguém.
 */
export function mergeItems(items, previousBody, format) {
  const body = previousBody.replaceAll("\r\n", "\n");
  const announced = parseAnnounced(body);
  const entries = items.map((item) => ({ item, fingerprint: toFingerprint(item) }));
  const newItems = entries.filter(({ fingerprint }) => isNew(fingerprint, announced)).map(({ item }) => item);

  for (const { fingerprint } of entries) {
    const revisions = announced.get(fingerprint.id) ?? new Set();
    if (fingerprint.revision !== "sem-detalhe") {
      revisions.delete("sem-detalhe");
    }
    if (fingerprint.revision !== "sem-detalhe" || revisions.size === 0) {
      revisions.add(fingerprint.revision);
    }
    announced.set(fingerprint.id, revisions);
  }

  const wrap = (id, text) => `<!-- robo-nfse:item ${id} -->\n${text}\n<!-- robo-nfse:fim -->`;
  const current = entries.map(({ item, fingerprint }) =>
    wrap(fingerprint.id, [`#### ${item.title}`, "", ...item.lines].join("\n")),
  );
  const currentIds = new Set(entries.map(({ fingerprint }) => fingerprint.id));
  const earlier = [...body.matchAll(ITEM_BLOCK)]
    .filter(([, id]) => !currentIds.has(id))
    .map(([, id, text]) => wrap(id, text));

  const marker = formatAnnounced(announced);
  let nextBody = format(current, earlier, marker);
  while (nextBody.length > MAX_BODY_LENGTH && earlier.length > 0) {
    earlier.pop();
    nextBody = format(current, earlier, marker);
  }
  while (nextBody.length > MAX_BODY_LENGTH && current.length > 0) {
    current.pop();
    nextBody = format([...current, "Há mais itens no resumo da execução."], earlier, marker);
  }
  return { body: nextBody, newItems, isUnchanged: nextBody.trim() === body.trim() };
}

function formatStage({ date, deployed }) {
  return `${formatDate(date)}${deployed ? ", implantada" : ", prevista"}`;
}

export function formatSchedule(releases) {
  if (releases.length === 0) {
    return ["O cronograma não pôde ser lido nesta execução."];
  }
  return [
    "| Release | Produção restrita | Produção |",
    "|---|---|---|",
    ...releases.map(
      ({ release, restricted, production }) =>
        `| Release ${release} | ${formatStage(restricted)} | ${formatStage(production)} |`,
    ),
  ];
}

export function formatChangeIssue(report, previousBody = "") {
  return mergeItems(report.changes, previousBody, (current, earlier, marker) =>
    joinLines([
      "As fontes oficiais da NFS-e nacional estão diferentes do registrado em `docs/fontes-nfse.md`. **Nenhuma regra foi alterada.**",
      "",
      ...(report.failures.length > 0
        ? ["Parte das fontes não pôde ser lida nesta execução. Veja a issue de falha de acesso.", ""]
        : []),
      "### Mudanças",
      "",
      ...current.flatMap((item) => [item, ""]),
      ...(earlier.length > 0
        ? ["### Avisadas antes e não vistas nesta execução", "", ...earlier.flatMap((item) => [item, ""])]
        : []),
      "### Cronograma da NT 009 na página oficial",
      "",
      ...formatSchedule(report.releases),
      "",
      `Fonte: ${formatUrl(toPageUrl(SCHEDULE_PAGE.path))}`,
      "",
      "### O que fazer",
      "",
      "1. Abra o endereço oficial e confira a versão e o SHA-256.",
      "2. Atualize `docs/fontes-nfse.md` e rode `npm run sync:nfse --workspace=@audita-reforma/dados`. Revise no diff cada item incluído.",
      "3. Avalie as regras em outro pull request. O robô não altera nenhuma.",
      "4. Depois do merge, feche esta issue. O robô não a fecha.",
      "",
      marker,
    ]),
  );
}

const FAILURE_TITLES = {
  access: "sem acesso",
  format: "formato não reconhecido",
  blocked: "download recusado",
};

/** Queda de rede vira um item por domínio; problema de formato ou recusa, um item por fonte. */
export function toFailureItems(failures) {
  const items = new Map();
  for (const { kind, host, source, url, message } of failures) {
    const isAccess = kind === "access";
    const id = isAccess ? `acesso:${host}` : `${kind}:${url}`;
    const item = items.get(id) ?? {
      id,
      revision: isAccess ? "sem acesso" : message,
      title: `${isAccess ? host : source}: ${FAILURE_TITLES[kind] ?? "falha"}`,
      lines: [],
    };
    item.lines.push(`- ${source}: ${message}. ${formatUrl(url)}`);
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

export function formatFailureIssue(items, runUrl, previousBody = "") {
  return mergeItems(items, previousBody, (current, earlier, marker) =>
    joinLines([
      "O robô não conseguiu conferir todas as fontes oficiais da NFS-e nacional. **Isto não é aviso de versão nova.**",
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
      "1. **Sem acesso:** abra o endereço no navegador. Se o site estiver fora do ar, basta esperar a próxima execução.",
      "2. **Formato não reconhecido:** confira a página à mão, porque pode haver mudança ainda não avisada. Depois, ajuste `packages/dados/scripts/nfse/`.",
      "3. O robô fecha esta issue quando uma execução completa ler todas as fontes.",
      "",
      marker,
    ]),
  );
}

export function formatSummary({ report, allChanges, externalLinks, otherNotices }) {
  const list = (items) => (items.length > 0 ? items : ["- Nenhum item."]);
  return joinLines([
    "## Fontes oficiais da NFS-e nacional",
    "",
    `Fontes consultadas: ${report.sourceCount}. Mudanças: ${allChanges.length}. Falhas: ${report.failures.length}.`,
    "",
    "### Mudanças",
    "",
    ...list(allChanges.map(({ title }) => `- ${title}`)),
    "",
    "### Falhas de acesso ou de leitura",
    "",
    ...list(report.failures.map(({ source, url, message }) => `- ${source}: ${message}. ${formatUrl(url)}`)),
    "",
    "### Cronograma da NT 009",
    "",
    ...formatSchedule(report.releases),
    "",
    "### Notícias novas sem relação com o leiaute",
    "",
    ...list(otherNotices.map(({ title, url }) => `- ${title}: ${formatUrl(url)}`)),
    "",
    "### Links fora dos domínios permitidos, ignorados e não abertos",
    "",
    ...list(externalLinks.map((url) => `- \`${url.replace(/[`\s]/g, "").slice(0, 300)}\``)),
  ]);
}
