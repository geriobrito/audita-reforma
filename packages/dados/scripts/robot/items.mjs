import { sha256Buffer } from "../parsers.mjs";

const MAX_BODY_LENGTH = 60_000;

const shortHash = (text) => sha256Buffer(Buffer.from(text, "utf8")).slice(0, 16);

export function toFingerprint({ id, revision }) {
  return { id: shortHash(id), revision: revision === null ? "sem-detalhe" : shortHash(revision) };
}

/** Limita o aviso: o excedente vira um item só, com impressão digital própria. */
export function limitChanges(changes, max) {
  if (changes.length <= max) {
    return changes;
  }
  const rest = changes.slice(max);
  return [
    ...changes.slice(0, max),
    {
      id: "excedente",
      revision: rest.map(({ id, revision }) => `${id}=${revision}`).join("\n"),
      title: `Mais ${rest.length} mudanças além do limite deste aviso`,
      lines: ["- O resumo da execução traz a lista completa."],
    },
  ];
}

export const joinLines = (lines) => `${lines.join("\n")}\n`;

function parseAnnounced(body, robot) {
  const marker = new RegExp(`<!-- ${robot}:avisadas ([0-9a-z:, -]*) -->`);
  const tokens = (marker.exec(body)?.[1] ?? "").split(",").filter(Boolean);
  const announced = new Map();
  for (const token of tokens) {
    const [id = "", revision = ""] = token.split(":");
    announced.set(id, new Set([...(announced.get(id) ?? []), revision]));
  }
  return announced;
}

function formatAnnounced(announced, robot) {
  const tokens = [...announced].flatMap(([id, revisions]) => [...revisions].map((item) => `${id}:${item}`));
  return `<!-- ${robot}:avisadas ${tokens.sort().join(",")} -->`;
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
 * restante atualiza o texto sem comentário, porque editar uma issue não notifica ninguém. `robot` é o
 * prefixo dos marcadores: só letras minúsculas e hífen, e nunca muda enquanto houver issue aberta.
 */
export function mergeItems(robot, items, previousBody, format) {
  const body = previousBody.replaceAll("\r\n", "\n");
  const announced = parseAnnounced(body, robot);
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

  const wrap = (id, text) => `<!-- ${robot}:item ${id} -->\n${text}\n<!-- ${robot}:fim -->`;
  const current = entries.map(({ item, fingerprint }) =>
    wrap(fingerprint.id, [`#### ${item.title}`, "", ...item.lines].join("\n")),
  );
  const currentIds = new Set(entries.map(({ fingerprint }) => fingerprint.id));
  const itemBlock = new RegExp(
    `<!-- ${robot}:item ([0-9a-f]{16}) -->\\n([\\s\\S]*?)\\n<!-- ${robot}:fim -->`,
    "g",
  );
  const earlier = [...body.matchAll(itemBlock)]
    .filter(([, id]) => !currentIds.has(id))
    .map(([, id, text]) => wrap(id, text));

  const marker = formatAnnounced(announced, robot);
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
